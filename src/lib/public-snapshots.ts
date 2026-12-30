/**
 * Compact public page snapshots — written on desk/cron data changes,
 * read as 1–3 well-known KV keys on visitor GETs.
 *
 * Never uses kv.list. Never walks the full store on a public request
 * when the snapshot is warm. Most keys: missing snapshot → load store
 * once, rebuild all snapshots, return (no N+1). `/results` is special:
 * a cold `public:results:v1` heals from thin `public:originals:v1` (or
 * empty) and never loads `app_data` on the visitor GET.
 */

import {
  ALERTS_MAX_AGE_DAYS,
  filterFreshAlertCards,
  selectAlerts,
} from "@/lib/alerts";
import {
  dedupeAthleticsMatchups,
  selectNextWeekAthletics,
  selectThisWeekAthletics,
} from "@/lib/athletics";
import { getTraverseDataKv } from "@/lib/data/kv";
import {
  isBannedOriginalSlug,
  isKilledOriginalSlug,
} from "@/lib/data/scrub";
import {
  buildEmailEditionSnapshot,
  emailDetroitDateKey,
  selectHomeAroundTheBay,
} from "@/lib/email-editions";
import { detroitDateKey } from "@/lib/editions";
import {
  dedupeEvents,
  eventInUpcomingWindow,
  isCivicEvent,
  isHsAthleticsEventSource,
  isPublicEventsListing,
  looksLikeLowValueListing,
  looksLikeMeeting,
  looksLikeSchoolOperationalDay,
  selectTonightEvents,
} from "@/lib/events";
import {
  buildResultsSnapshotFromOriginalCards,
  buildResultsSnapshotFromStories,
  emptyResultsSnapshot,
  eventResultNameForStory,
  type PublicResultsSnapshot,
} from "@/lib/event-results";
import { getPublicOriginalByline } from "@/lib/originals";
import type { SchoolClosingsState } from "@/lib/school-closings";
import { clusterStories } from "@/lib/pull/cluster";
import {
  groupSchoolDaysByDistrict,
  getSchoolCalendarPdfUrls,
  getSchoolCalendarUrls,
  selectUpcomingSchoolDays,
  sourceIdForDistrict,
} from "@/lib/schools";
import {
  buildNewsSitemapXml,
  buildSitemapXml,
  NEWS_SITEMAP_CACHE_KEY,
  SITEMAP_CACHE_KEY,
  SITEMAP_TTL_SECONDS,
} from "@/lib/sitemap";
import { looksLikeNonLocalSports, selectSportsStories } from "@/lib/sports";
import {
  groupShowsByVenue,
  normalizeShowTitle,
  type PublicShowVenueGroup,
} from "@/lib/shows";
import { storySectionLabel } from "@/lib/story-display";
import {
  emptySectionHeaders,
  type SectionHeadersMap,
} from "@/lib/section-headers";
import { resolvePageCopy } from "@/lib/page-copy";
import { getSiteId, siteOrigin } from "@/lib/sites";
import type {
  AppData,
  AthleticsGame,
  ClusteredStory,
  EditionSnapshot,
  EditionStoryCard,
  EmailEditionSnapshot,
  EmailLetterSendRecord,
  EmailStoryCard,
  EventItem,
  PageCopy,
  SchoolCalendarItem,
  Source,
  Story,
} from "@/lib/types";

function selectCivicUpcoming(
  events: EventItem[],
  sources: Source[],
  nowMs: number,
): EventItem[] {
  const now = new Date(nowMs);
  return dedupeEvents(events)
    .filter((e) => isCivicEvent(e, sources))
    .filter((e) => !looksLikeSchoolOperationalDay(e.title))
    .filter((e) => eventInUpcomingWindow(e, now));
}

/** Well-known public snapshot keys (never list prefixes on GET). */
export const PUBLIC_KEYS = {
  home: "public:home:v1",
  schools: "public:schools:v1",
  events: "public:events:v1",
  civic: "public:civic:v1",
  sports: "public:sports:v1",
  shows: "public:shows:v1",
  email: "public:email:v1",
  alerts: "public:alerts:v1",
  editions: "public:editions:v1",
  emailArchive: "public:email-archive:v1",
  originals: "public:originals:v1",
  /** Thin event-results hub cards (no bodies). */
  results: "public:results:v1",
  /** Thin photo-header pointers for section pages (no image bytes). */
  sectionHeaders: "public:section-headers:v1",
  /** Desk-editable Events dek + About essay (thin text only). */
  pageCopy: "public:page-copy:v1",
} as const;

export type PublicSnapshotKey = (typeof PUBLIC_KEYS)[keyof typeof PUBLIC_KEYS];

export type PublicAlertCard = {
  id: string;
  title: string;
  dek: string;
  url: string;
  source_name: string;
  published_at: string;
};

export type PublicLeadCard = {
  id: string;
  title: string;
  dek: string;
  url: string;
  published_at: string;
  is_original: true;
  byline: string | null;
  slug: string | null;
  image_url: string | null;
  image_credit: string | null;
  image_caption: string | null;
};

export type PublicAroundCard = {
  id: string;
  title: string;
  dek: string;
  url: string;
  published_at: string;
  sources: Array<{ id: string; name: string }>;
  is_original: false;
  byline: null;
  slug: null;
  image_url: null;
  body: null;
};

export type PublicHomeSnapshot = {
  v: 1;
  captured_at: string;
  lead: PublicLeadCard | null;
  around: PublicAroundCard[];
  weekendEvents: EventItem[];
  civic: EventItem[];
  alerts: PublicAlertCard[];
};

export type PublicSchoolsSnapshot = {
  v: 1;
  captured_at: string;
  districts: Array<{
    district: string;
    calendarUrl: string | null;
    calendarPdfUrl: string | null;
    months: Array<{
      key: string;
      name: string;
      items: SchoolCalendarItem[];
    }>;
  }>;
  /**
   * Desk closings row as stored (may be a prior Detroit day).
   * Page filters with schoolClosingsForDisplay — never show stale as live.
   */
  closings: SchoolClosingsState | null;
};

export type PublicEventsSnapshot = {
  v: 1;
  captured_at: string;
  featured: EventItem[];
  upcoming: EventItem[];
};

export type PublicCivicSnapshot = {
  v: 1;
  captured_at: string;
  events: EventItem[];
};

export type PublicSportsStoryCard = {
  id: string;
  title: string;
  url: string;
  published_at: string;
  source_id: string;
  source_name: string;
  beat_id: string;
};

export type PublicSportsSnapshot = {
  v: 1 | 2;
  captured_at: string;
  weekGames: AthleticsGame[];
  /** Rolling window after This week. Missing on stale v1 KV rows. */
  nextWeekGames?: AthleticsGame[];
  stories: PublicSportsStoryCard[];
};

export type PublicShowsSnapshot = {
  v: 1;
  captured_at: string;
  /** Every venue slot; listings may be empty. */
  venues: PublicShowVenueGroup[];
};

/** Section page photo headers — pointers only. */
export type PublicSectionHeadersSnapshot = {
  v: 1;
  captured_at: string;
  headers: SectionHeadersMap;
};

/** Desk-editable static page copy (resolved defaults applied). */
export type PublicPageCopySnapshot = {
  v: 1;
  captured_at: string;
  copy: PageCopy;
};

export type PublicEmailSnapshot = {
  v: 1;
  captured_at: string;
  letter: EmailEditionSnapshot;
};

export type PublicAlertsSnapshot = {
  v: 1;
  captured_at: string;
  alerts: PublicAlertCard[];
};

export type PublicEditionsSnapshot = {
  v: 1;
  captured_at: string;
  editions: EditionSnapshot[];
};

export type PublicEmailArchiveSnapshot = {
  v: 1;
  captured_at: string;
  letters: EmailEditionSnapshot[];
  /** Live send markers keyed by Detroit date. Missing on older snapshots. */
  sends?: Record<string, EmailLetterSendRecord>;
};

export type PublicOriginalCard = {
  id: string;
  slug: string;
  title: string;
  dek: string;
  body: string | null;
  url: string;
  published_at: string;
  byline: string | null;
  image_url: string | null;
  image_credit: string | null;
  image_caption: string | null;
  source_urls: string[];
  section: string | null;
  event_result?: boolean;
  event_name?: string | null;
};

export type { PublicResultsSnapshot };

export type PublicOriginalsSnapshot = {
  v: 1;
  captured_at: string;
  /** slug → original (published staff pieces only). */
  bySlug: Record<string, PublicOriginalCard>;
};

const EVENTS_HORIZON_DAYS = 12;

function compactEvent(e: EventItem): EventItem {
  const out: EventItem = {
    id: e.id,
    title: e.title,
    starts_at: e.starts_at,
    place: e.place,
    url: e.url,
    source_id: e.source_id,
  };
  if (e.time_unknown) out.time_unknown = true;
  return out;
}

function toLead(lead: ClusteredStory | Story): PublicLeadCard {
  return {
    id: lead.id,
    title: lead.title,
    dek: lead.dek,
    url: lead.url,
    published_at: lead.published_at,
    is_original: true,
    byline: lead.is_original ? getPublicOriginalByline() : lead.byline,
    slug: lead.slug,
    image_url: lead.image_url,
    image_credit:
      "image_credit" in lead && typeof lead.image_credit === "string"
        ? lead.image_credit
        : null,
    image_caption:
      "image_caption" in lead && typeof lead.image_caption === "string"
        ? lead.image_caption
        : null,
  };
}

function toAround(c: ClusteredStory): PublicAroundCard {
  return {
    id: c.id,
    title: c.title,
    dek: c.dek,
    url: c.url,
    published_at: c.published_at,
    sources: c.sources.map((s) => ({ id: s.id, name: s.name })),
    is_original: false,
    byline: null,
    slug: null,
    image_url: null,
    body: null,
  };
}

/** Normalize story URLs for cluster ↔ letter/edition card matching. */
function normalizeHomeCardUrl(url: string | null | undefined): string {
  if (!url) return "";
  try {
    const u = new URL(url.trim());
    u.hash = "";
    const path = u.pathname.replace(/\/+$/, "") || "/";
    return `${u.protocol}//${u.hostname.toLowerCase()}${path}${u.search}`.toLowerCase();
  } catch {
    return url.trim().replace(/\/+$/, "").toLowerCase();
  }
}

function findClusterByUrl(
  clusters: ClusteredStory[],
  url: string,
): ClusteredStory | undefined {
  const want = normalizeHomeCardUrl(url);
  if (!want) return undefined;
  return (
    clusters.find((c) => c.url === url) ??
    clusters.find((c) => normalizeHomeCardUrl(c.url) === want)
  );
}

function validPublishedAt(iso: string | null | undefined): string | null {
  if (!iso?.trim()) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/** Desk-locked edition bay card → public homepage card (enrich from clusters). */
function toAroundFromEditionCard(
  card: EditionStoryCard,
  clusters: ClusteredStory[],
  fallbackPublishedAt: string,
): PublicAroundCard {
  const byUrl = findClusterByUrl(clusters, card.url);
  const published_at =
    validPublishedAt(card.published_at) ||
    validPublishedAt(byUrl?.published_at) ||
    fallbackPublishedAt;
  if (byUrl) {
    return {
      ...toAround(byUrl),
      title: card.title,
      dek: card.dek,
      published_at,
    };
  }
  return {
    id: `desk_${card.url}`,
    title: card.title,
    dek: card.dek,
    url: card.url,
    published_at,
    sources: card.sources.map((name) => ({ id: "", name })),
    is_original: false,
    byline: null,
    slug: null,
    image_url: null,
    body: null,
  };
}

/** Morning-letter card → public homepage Around card (enrich from clusters). */
function toAroundFromEmailCard(
  card: Pick<EmailStoryCard, "title" | "dek" | "url" | "sources">,
  clusters: ClusteredStory[],
  fallbackPublishedAt: string,
): PublicAroundCard {
  const byUrl = findClusterByUrl(clusters, card.url);
  if (byUrl) {
    return {
      ...toAround(byUrl),
      title: card.title,
      dek: card.dek,
      published_at:
        validPublishedAt(byUrl.published_at) || fallbackPublishedAt,
    };
  }
  return {
    id: `letter_${card.url}`,
    title: card.title,
    dek: card.dek,
    url: card.url,
    // EmailStoryCard has no published_at — never write "" (formatBayDay throws).
    published_at: fallbackPublishedAt,
    sources: card.sources.map((name) => ({ id: "", name })),
    is_original: false,
    byline: null,
    slug: null,
    image_url: null,
    body: null,
  };
}

function toAlert(a: {
  id: string;
  title: string;
  dek: string;
  url: string;
  source_name: string;
  published_at: string;
}): PublicAlertCard {
  return {
    id: a.id,
    title: a.title,
    dek: a.dek,
    url: a.url,
    source_name: a.source_name,
    published_at: a.published_at,
  };
}

export function buildHomeSnapshot(data: AppData, at = new Date()): PublicHomeSnapshot {
  const clusters = clusterStories(data.stories, data.sources);
  const originals = clusters.filter((c) => {
    if (!c.is_original) return false;
    const slug = c.slug?.trim();
    // Nick unpublished; never homepage-lead killed slugs (even if Story flaps back).
    if (slug && isKilledOriginalSlug(slug)) return false;
    if (slug && isBannedOriginalSlug(slug)) return false;
    return true;
  });
  // Drop every card that already ran in a past letter or homepage edition.
  // Staff original lead stays even if it also ran yesterday — never invent a lead.
  // Desk lock on today’s homepage edition wins over everything else.
  // Otherwise prefer today’s locked morning-letter cards, then hard-news
  // backfill to 8–10 so the main column balances the right rail.
  const todayKey = detroitDateKey(at);
  const todayEdition = (data.editions ?? []).find((e) => e.date === todayKey);
  const aroundLocked = Boolean(
    todayEdition?.around_locked && Array.isArray(todayEdition.around),
  );
  const lead = originals[0] ?? null;
  const capturedAt = at.toISOString();
  const around: PublicAroundCard[] = aroundLocked
    ? todayEdition!.around.map((card) =>
        toAroundFromEditionCard(card, clusters, capturedAt),
      )
    : (() => {
        const { seeded, backfill } = selectHomeAroundTheBay(
          clusters,
          data.editions,
          data.email_editions,
          at,
          {
            homepageLeadUrl: lead?.url ?? null,
            maxUpNorth: 3,
          },
        );
        return [
          ...seeded.map((card) =>
            toAroundFromEmailCard(card, clusters, capturedAt),
          ),
          ...backfill.map(toAround),
        ];
      })();
  const weekendEvents = selectTonightEvents(data.events, data.sources, {
    now: at,
    limit: 6,
    horizonDays: 5,
    maxPerSource: 3,
    timedOnly: true,
  }).map(compactEvent);
  const civic = selectCivicUpcoming(data.events, data.sources, at.getTime())
    .slice(0, 6)
    .map(compactEvent);
  const alerts = selectAlerts(data.stories, data.sources, {
    limit: 3,
    maxAgeDays: ALERTS_MAX_AGE_DAYS,
    now: at,
  }).map(toAlert);

  return {
    v: 1,
    captured_at: capturedAt,
    lead: lead ? toLead(lead) : null,
    around,
    weekendEvents,
    civic,
    alerts,
  };
}

/**
 * Heal warm/cold public:home:v1 rows that seeded letter cards with empty
 * published_at (PR #147 regression). formatBayDay("") throws RangeError and
 * 500s the homepage — fill from captured_at so a code deploy alone restores /.
 */
export function healHomeAroundPublishedAt(
  snap: PublicHomeSnapshot,
): PublicHomeSnapshot {
  const fallback =
    validPublishedAt(snap.captured_at) || new Date().toISOString();
  let changed = false;
  const around = snap.around.map((card) => {
    if (validPublishedAt(card.published_at)) return card;
    changed = true;
    return { ...card, published_at: fallback };
  });
  return changed ? { ...snap, around } : snap;
}

export function buildSchoolsSnapshot(
  data: AppData,
  at = new Date(),
): PublicSchoolsSnapshot {
  const upcoming = selectUpcomingSchoolDays(data.schools ?? [], at);
  // AA: always show Ypsilanti / Saline / Chelsea / Dexter / AAPS chips so
  // Full calendar outbound is visible before Desk import. Traverse still
  // hides empty districts until dates exist.
  const grouped = groupSchoolDaysByDistrict(upcoming, {
    includeEmpty: getSiteId() === "ann-arbor",
  });
  const districts = grouped.map((block) => {
    const sourceId = sourceIdForDistrict(block.district);
    const source = sourceId
      ? data.sources.find((s) => s.id === sourceId)
      : undefined;
    return {
      district: block.district,
      calendarUrl:
        source?.calendar_url ||
        getSchoolCalendarUrls()[block.district] ||
        null,
      calendarPdfUrl:
        source?.calendar_pdf_url ||
        getSchoolCalendarPdfUrls()[block.district] ||
        null,
      months: block.months,
    };
  });
  const closings =
    data.school_closings && data.school_closings.v === 1
      ? data.school_closings
      : null;
  return { v: 1, captured_at: at.toISOString(), districts, closings };
}

export function buildEventsSnapshot(
  data: AppData,
  at = new Date(),
): PublicEventsSnapshot {
  const featured = selectTonightEvents(data.events, data.sources, {
    now: at,
    limit: 3,
    horizonDays: EVENTS_HORIZON_DAYS,
    maxPerSource: 2,
    timedOnly: true,
  }).map(compactEvent);

  const upcoming = dedupeEvents(data.events)
    .filter(
      (e) =>
        !isHsAthleticsEventSource(e.source_id) &&
        eventInUpcomingWindow(e, at, {
          horizonMs: EVENTS_HORIZON_DAYS * 24 * 60 * 60 * 1000,
        }) &&
        isPublicEventsListing(e, data.sources),
    )
    .map(compactEvent);

  return {
    v: 1,
    captured_at: at.toISOString(),
    featured,
    upcoming,
  };
}

export function buildCivicSnapshot(
  data: AppData,
  at = new Date(),
): PublicCivicSnapshot {
  return {
    v: 1,
    captured_at: at.toISOString(),
    events: selectCivicUpcoming(
      data.events,
      data.sources,
      at.getTime(),
    ).map(compactEvent),
  };
}

export function buildSportsSnapshot(
  data: AppData,
  at = new Date(),
): PublicSportsSnapshot {
  const athletics = data.athletics ?? [];
  const weekGames = dedupeAthleticsMatchups(
    selectThisWeekAthletics(athletics, at),
  );
  const nextWeekGames = dedupeAthleticsMatchups(
    selectNextWeekAthletics(athletics, at),
  );
  const all = selectSportsStories(data.stories, data.sources, { limit: 40 });
  const seen = new Set<string>();
  const stories: PublicSportsStoryCard[] = [];
  for (const item of all) {
    const key = item.title.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    stories.push({
      id: item.id,
      title: item.title,
      url: item.url,
      published_at: item.published_at,
      source_id: item.source_id,
      source_name: item.source_name,
      beat_id: item.beat_id,
    });
  }
  return {
    v: 2,
    captured_at: at.toISOString(),
    weekGames,
    nextWeekGames,
    stories,
  };
}

export function buildShowsSnapshot(
  data: AppData,
  at = new Date(),
): PublicShowsSnapshot {
  return {
    v: 1,
    captured_at: at.toISOString(),
    venues: groupShowsByVenue(data.shows ?? [], at),
  };
}

export function buildEmailSnapshot(
  data: AppData,
  at = new Date(),
): PublicEmailSnapshot {
  const today = emailDetroitDateKey(at);
  const stored = (data.email_editions ?? []).find((e) => e.date === today);
  // Prefer today’s Desk/captured letter so public /email matches preview/send
  // (and weather-line / card-picker saves do not silently rebuild the bay).
  return {
    v: 1,
    captured_at: at.toISOString(),
    letter: stored ?? buildEmailEditionSnapshot(data, at),
  };
}

export function buildAlertsSnapshot(
  data: AppData,
  at = new Date(),
): PublicAlertsSnapshot {
  return {
    v: 1,
    captured_at: at.toISOString(),
    alerts: selectAlerts(data.stories, data.sources, {
      limit: 20,
      maxAgeDays: ALERTS_MAX_AGE_DAYS,
      now: at,
    }).map(toAlert),
  };
}

export function buildEditionsSnapshot(
  data: AppData,
  at = new Date(),
): PublicEditionsSnapshot {
  const editions = [...(data.editions ?? [])].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  return { v: 1, captured_at: at.toISOString(), editions };
}

export function buildEmailArchiveSnapshot(
  data: AppData,
  at = new Date(),
): PublicEmailArchiveSnapshot {
  const letters = [...(data.email_editions ?? [])].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const sends: Record<string, EmailLetterSendRecord> = {};
  for (const [date, record] of Object.entries(data.email_letter_sends ?? {})) {
    if (record && typeof record.sent_at === "string") {
      sends[date] = record;
    }
  }
  return { v: 1, captured_at: at.toISOString(), letters, sends };
}

export function buildOriginalsSnapshot(
  data: AppData,
  at = new Date(),
): PublicOriginalsSnapshot {
  const bySlug: Record<string, PublicOriginalCard> = {};
  for (const story of data.stories) {
    if (!story.is_original) continue;
    const slug = story.slug?.trim();
    if (!slug || isBannedOriginalSlug(slug) || isKilledOriginalSlug(slug)) {
      continue;
    }
    const card: PublicOriginalCard = {
      id: story.id,
      slug,
      title: story.title,
      dek: story.dek,
      body: story.body,
      url: story.url,
      published_at: story.published_at,
      byline: getPublicOriginalByline(),
      image_url: story.image_url,
      image_credit: story.image_credit ?? null,
      image_caption: story.image_caption ?? null,
      source_urls: story.source_urls ?? [],
      section: storySectionLabel(story, data.sources, data.beats),
    };
    const inferredName =
      (story.event_result && story.event_name?.trim()) ||
      null;
    if (inferredName) {
      card.event_result = true;
      card.event_name = inferredName;
    } else {
      const fromTitle = eventResultNameForStory(story);
      if (fromTitle) {
        card.event_result = true;
        card.event_name = fromTitle;
      }
    }
    bySlug[slug] = card;
  }
  return { v: 1, captured_at: at.toISOString(), bySlug };
}

export function buildResultsSnapshot(
  data: AppData,
  at = new Date(),
): PublicResultsSnapshot {
  return buildResultsSnapshotFromStories(data.stories, at, {
    origin: siteOrigin(),
  });
}

export function buildSectionHeadersSnapshot(
  data: AppData,
  at = new Date(),
): PublicSectionHeadersSnapshot {
  const headers: SectionHeadersMap = {
    ...emptySectionHeaders(),
    ...(data.section_headers ?? {}),
  };
  return { v: 1, captured_at: at.toISOString(), headers };
}

export function buildPageCopySnapshot(
  data: AppData,
  at = new Date(),
): PublicPageCopySnapshot {
  return {
    v: 1,
    captured_at: at.toISOString(),
    copy: resolvePageCopy(data.page_copy),
  };
}

/** Build every public snapshot from an in-memory store (no KV reads). */
export function buildAllPublicSnapshots(data: AppData, at = new Date()) {
  return {
    home: buildHomeSnapshot(data, at),
    schools: buildSchoolsSnapshot(data, at),
    events: buildEventsSnapshot(data, at),
    civic: buildCivicSnapshot(data, at),
    sports: buildSportsSnapshot(data, at),
    shows: buildShowsSnapshot(data, at),
    email: buildEmailSnapshot(data, at),
    alerts: buildAlertsSnapshot(data, at),
    editions: buildEditionsSnapshot(data, at),
    emailArchive: buildEmailArchiveSnapshot(data, at),
    originals: buildOriginalsSnapshot(data, at),
    results: buildResultsSnapshot(data, at),
    sectionHeaders: buildSectionHeadersSnapshot(data, at),
    pageCopy: buildPageCopySnapshot(data, at),
  };
}

const snapshotGlobals = globalThis as typeof globalThis & {
  __tnPublicSnapshots?: Map<string, unknown>;
  __tnPublicSnapshotsWriting?: boolean;
  /** Newest AppData waiting while a full snapshot write is in flight. */
  __tnPublicSnapshotsPending?: AppData | null;
};

/** Shared across Next route/page bundles in `next dev`. Worker has one isolate. */
function memSnapshots(): Map<string, unknown> {
  if (!snapshotGlobals.__tnPublicSnapshots) {
    snapshotGlobals.__tnPublicSnapshots = new Map();
  }
  return snapshotGlobals.__tnPublicSnapshots;
}

function rememberAll(
  all: ReturnType<typeof buildAllPublicSnapshots>,
): void {
  const mem = memSnapshots();
  mem.set(PUBLIC_KEYS.home, all.home);
  mem.set(PUBLIC_KEYS.schools, all.schools);
  mem.set(PUBLIC_KEYS.events, all.events);
  mem.set(PUBLIC_KEYS.civic, all.civic);
  mem.set(PUBLIC_KEYS.sports, all.sports);
  mem.set(PUBLIC_KEYS.shows, all.shows);
  mem.set(PUBLIC_KEYS.email, all.email);
  mem.set(PUBLIC_KEYS.alerts, all.alerts);
  mem.set(PUBLIC_KEYS.editions, all.editions);
  mem.set(PUBLIC_KEYS.emailArchive, all.emailArchive);
  mem.set(PUBLIC_KEYS.originals, all.originals);
  mem.set(PUBLIC_KEYS.results, all.results);
  mem.set(PUBLIC_KEYS.sectionHeaders, all.sectionHeaders);
  mem.set(PUBLIC_KEYS.pageCopy, all.pageCopy);
}

async function persistAllPublicSnapshots(data: AppData): Promise<void> {
  const at = new Date();
  const all = buildAllPublicSnapshots(data, at);
  rememberAll(all);

  const kv = await getTraverseDataKv();
  if (!kv) return;

  const puts: Array<Promise<void>> = [
    kv.put(PUBLIC_KEYS.home, JSON.stringify(all.home)),
    kv.put(PUBLIC_KEYS.schools, JSON.stringify(all.schools)),
    kv.put(PUBLIC_KEYS.events, JSON.stringify(all.events)),
    kv.put(PUBLIC_KEYS.civic, JSON.stringify(all.civic)),
    kv.put(PUBLIC_KEYS.sports, JSON.stringify(all.sports)),
    kv.put(PUBLIC_KEYS.shows, JSON.stringify(all.shows)),
    kv.put(PUBLIC_KEYS.email, JSON.stringify(all.email)),
    kv.put(PUBLIC_KEYS.alerts, JSON.stringify(all.alerts)),
    kv.put(PUBLIC_KEYS.editions, JSON.stringify(all.editions)),
    kv.put(PUBLIC_KEYS.emailArchive, JSON.stringify(all.emailArchive)),
    kv.put(PUBLIC_KEYS.originals, JSON.stringify(all.originals)),
    kv.put(PUBLIC_KEYS.results, JSON.stringify(all.results)),
    kv.put(PUBLIC_KEYS.sectionHeaders, JSON.stringify(all.sectionHeaders)),
    kv.put(PUBLIC_KEYS.pageCopy, JSON.stringify(all.pageCopy)),
    kv.put(
      SITEMAP_CACHE_KEY,
      buildSitemapXml({
        stories: data.stories,
        editions: data.editions,
        email_editions: data.email_editions,
      }),
      { expirationTtl: SITEMAP_TTL_SECONDS },
    ),
    kv.put(
      NEWS_SITEMAP_CACHE_KEY,
      buildNewsSitemapXml({
        stories: data.stories,
      }),
      { expirationTtl: SITEMAP_TTL_SECONDS },
    ),
  ];
  await Promise.all(puts);
}

/**
 * Persist all public snapshots + warm the sitemap cache.
 * Call after desk/cron mutations (via saveStore). Uses the data already in hand.
 *
 * Concurrent callers no longer drop on the floor: while a write is in flight,
 * later saves stash the newest AppData and flush it when the current write
 * finishes. That keeps /email/[date] from freezing on a prior morning when
 * Desk lock + send + pull overlap (incident Dec 16–17 2026).
 */
export async function writeAllPublicSnapshots(data: AppData): Promise<void> {
  if (snapshotGlobals.__tnPublicSnapshotsWriting) {
    snapshotGlobals.__tnPublicSnapshotsPending = data;
    return;
  }
  snapshotGlobals.__tnPublicSnapshotsWriting = true;
  try {
    let current: AppData | null = data;
    while (current) {
      await persistAllPublicSnapshots(current);
      current = snapshotGlobals.__tnPublicSnapshotsPending ?? null;
      snapshotGlobals.__tnPublicSnapshotsPending = null;
    }
  } finally {
    snapshotGlobals.__tnPublicSnapshotsWriting = false;
    // A late enqueue after the while-loop exited but before finally — rare.
    const leftover = snapshotGlobals.__tnPublicSnapshotsPending;
    if (leftover) {
      snapshotGlobals.__tnPublicSnapshotsPending = null;
      // Fire-and-forget would race; recurse synchronously via await.
      await writeAllPublicSnapshots(leftover);
    }
  }
}

/**
 * Cheap email + archive public KV write (2 puts). Use after morning-letter
 * capture / live send so /email and /email/YYYY-MM-DD stay shareable even when
 * a full writeAllPublicSnapshots hits Worker limits or is still draining.
 */
export async function writeEmailPublicSnapshots(data: AppData): Promise<void> {
  const at = new Date();
  const email = buildEmailSnapshot(data, at);
  const emailArchive = buildEmailArchiveSnapshot(data, at);
  const mem = memSnapshots();
  mem.set(PUBLIC_KEYS.email, email);
  mem.set(PUBLIC_KEYS.emailArchive, emailArchive);

  const kv = await getTraverseDataKv();
  if (!kv) return;
  await Promise.all([
    kv.put(PUBLIC_KEYS.email, JSON.stringify(email)),
    kv.put(PUBLIC_KEYS.emailArchive, JSON.stringify(emailArchive)),
  ]);
}

async function readJsonKey<T>(key: string): Promise<T | null> {
  const kv = await getTraverseDataKv();
  if (!kv) return null;
  try {
    const raw = await kv.get(key, "text");
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Read one public snapshot. On miss: load the store once, rebuild all
 * snapshots, return the requested one. Never N+1.
 */
export async function readPublicSnapshot<T>(
  key: PublicSnapshotKey,
  pick: (all: ReturnType<typeof buildAllPublicSnapshots>) => T,
): Promise<T> {
  const fromMem = memSnapshots().get(key);
  if (fromMem !== undefined) return fromMem as T;

  const cached = await readJsonKey<T>(key);
  if (cached) {
    memSnapshots().set(key, cached);
    return cached;
  }

  // Cold / missing: one store load + rebuild everything, then return.
  const { loadStore } = await import("@/lib/data/store");
  const data = await loadStore();
  // Scrub-on-load may have already rebuilt via saveStore.
  const afterLoad = memSnapshots().get(key);
  if (afterLoad !== undefined) return afterLoad as T;

  const all = buildAllPublicSnapshots(data);
  rememberAll(all);
  await writeAllPublicSnapshots(data);
  return pick(all);
}

export async function getHomeSnapshot(): Promise<PublicHomeSnapshot> {
  const snap = await readPublicSnapshot(PUBLIC_KEYS.home, (a) => a.home);
  const alerts = filterFreshAlertCards(snap.alerts, { limit: 3 });
  const dated = healHomeAroundPublishedAt(snap);
  const civic = (dated.civic ?? []).filter(
    (e) => !looksLikeSchoolOperationalDay(e.title),
  );
  const weekendEvents = (dated.weekendEvents ?? []).filter(
    (e) =>
      !looksLikeLowValueListing(e.title) &&
      !looksLikeSchoolOperationalDay(e.title),
  );
  const alertsChanged = alerts.length !== snap.alerts.length;
  const datesChanged = dated.around !== snap.around;
  const civicChanged = civic.length !== (snap.civic ?? []).length;
  const tonightChanged =
    weekendEvents.length !== (snap.weekendEvents ?? []).length;
  if (!alertsChanged && !datesChanged && !civicChanged && !tonightChanged) {
    return snap;
  }
  // Heal warm KV so a code deploy alone restores / after empty published_at
  // letter seeds (and drops stale alert strip rows).
  const healed: PublicHomeSnapshot = {
    ...dated,
    alerts,
    civic,
    weekendEvents,
  };
  memSnapshots().set(PUBLIC_KEYS.home, healed);
  const kv = await getTraverseDataKv();
  if (kv) {
    await kv.put(PUBLIC_KEYS.home, JSON.stringify(healed));
  }
  return healed;
}

export async function getSchoolsSnapshot(): Promise<PublicSchoolsSnapshot> {
  return readPublicSnapshot(PUBLIC_KEYS.schools, (a) => a.schools);
}

function healEventsSnapshot(snap: PublicEventsSnapshot): PublicEventsSnapshot {
  return {
    ...snap,
    featured: snap.featured.filter(
      (e) =>
        !looksLikeLowValueListing(e.title) &&
        !looksLikeSchoolOperationalDay(e.title),
    ),
    upcoming: snap.upcoming.filter(
      (e) =>
        !looksLikeLowValueListing(e.title) &&
        !looksLikeSchoolOperationalDay(e.title) &&
        !looksLikeMeeting(e.title),
    ),
  };
}

function healCivicSnapshot(snap: PublicCivicSnapshot): PublicCivicSnapshot {
  return {
    ...snap,
    events: snap.events.filter((e) => !looksLikeSchoolOperationalDay(e.title)),
  };
}

function healShowsSnapshot(snap: PublicShowsSnapshot): PublicShowsSnapshot {
  return {
    ...snap,
    venues: snap.venues.map((venue) => ({
      ...venue,
      listings: venue.listings.map((row) => ({
        ...row,
        title: normalizeShowTitle(row.title),
      })),
    })),
  };
}

function healSportsSnapshot(snap: PublicSportsSnapshot): PublicSportsSnapshot {
  return {
    ...snap,
    weekGames: dedupeAthleticsMatchups(snap.weekGames ?? []),
    nextWeekGames: dedupeAthleticsMatchups(snap.nextWeekGames ?? []),
    stories: (snap.stories ?? []).filter(
      (s) => !looksLikeNonLocalSports(s.title),
    ),
  };
}

export async function getEventsSnapshot(): Promise<PublicEventsSnapshot> {
  const snap = await readPublicSnapshot(PUBLIC_KEYS.events, (a) => a.events);
  return healEventsSnapshot(snap);
}

export async function getCivicSnapshot(): Promise<PublicCivicSnapshot> {
  const snap = await readPublicSnapshot(PUBLIC_KEYS.civic, (a) => a.civic);
  return healCivicSnapshot(snap);
}

export async function getSportsSnapshot(): Promise<PublicSportsSnapshot> {
  const snap = healSportsSnapshot(
    await readPublicSnapshot(PUBLIC_KEYS.sports, (a) => a.sports),
  );
  if (Array.isArray(snap.nextWeekGames)) return snap;

  // Stale v1 sports KV row without Next week — rebuild that slice.
  memSnapshots().delete(PUBLIC_KEYS.sports);
  const { loadStore } = await import("@/lib/data/store");
  const data = await loadStore();
  const rebuilt = healSportsSnapshot(buildSportsSnapshot(data));
  memSnapshots().set(PUBLIC_KEYS.sports, rebuilt);
  const kv = await getTraverseDataKv();
  if (kv) {
    await kv.put(PUBLIC_KEYS.sports, JSON.stringify(rebuilt));
  }
  return rebuilt;
}

export async function getShowsSnapshot(): Promise<PublicShowsSnapshot> {
  const snap = await readPublicSnapshot(PUBLIC_KEYS.shows, (a) => a.shows);
  return healShowsSnapshot(snap);
}

export async function getEmailSnapshot(): Promise<PublicEmailSnapshot> {
  return readPublicSnapshot(PUBLIC_KEYS.email, (a) => a.email);
}

export async function getAlertsSnapshot(): Promise<PublicAlertsSnapshot> {
  const snap = await readPublicSnapshot(PUBLIC_KEYS.alerts, (a) => a.alerts);
  const alerts = filterFreshAlertCards(snap.alerts, { limit: 20 });
  if (alerts.length === snap.alerts.length) return snap;
  const healed: PublicAlertsSnapshot = { ...snap, alerts };
  memSnapshots().set(PUBLIC_KEYS.alerts, healed);
  const kv = await getTraverseDataKv();
  if (kv) {
    await kv.put(PUBLIC_KEYS.alerts, JSON.stringify(healed));
  }
  return healed;
}

export async function getEditionsSnapshot(): Promise<PublicEditionsSnapshot> {
  return readPublicSnapshot(PUBLIC_KEYS.editions, (a) => a.editions);
}

export async function getEmailArchiveSnapshot(): Promise<PublicEmailArchiveSnapshot> {
  return readPublicSnapshot(PUBLIC_KEYS.emailArchive, (a) => a.emailArchive);
}

export async function getOriginalsSnapshot(): Promise<PublicOriginalsSnapshot> {
  return readPublicSnapshot(PUBLIC_KEYS.originals, (a) => a.originals);
}

/**
 * Thin /results hub. Never cold-rebuilds via loadStore + writeAll —
 * that path 1102'd when `public:results:v1` was missing after #145 while
 * pull/Desk save already could not finish a full snapshot write.
 */
export async function getResultsSnapshot(): Promise<PublicResultsSnapshot> {
  const key = PUBLIC_KEYS.results;
  const fromMem = memSnapshots().get(key);
  if (fromMem !== undefined) return fromMem as PublicResultsSnapshot;

  const cached = await readJsonKey<PublicResultsSnapshot>(key);

  // Heal from thin originals (one KV get) — never app_data.
  // Do not call getOriginalsSnapshot()/readPublicSnapshot here: those
  // still cold-rebuild the whole store on miss.
  const originals = await readJsonKey<PublicOriginalsSnapshot>(
    PUBLIC_KEYS.originals,
  );
  const at = new Date();
  const fromOriginals = originals
    ? buildResultsSnapshotFromOriginalCards(
        Object.values(originals.bySlug),
        at,
      )
    : null;
  const healed =
    fromOriginals && fromOriginals.stories.length > 0
      ? fromOriginals
      : cached ?? fromOriginals ?? emptyResultsSnapshot(at);

  if (cached && cached.stories.length > 0 && healed === cached) {
    memSnapshots().set(key, cached);
    return cached;
  }

  memSnapshots().set(key, healed);
  const kv = await getTraverseDataKv();
  if (kv) {
    try {
      await kv.put(key, JSON.stringify(healed));
    } catch {
      // Best-effort warm; page still returns 200 with healed/empty.
    }
  }
  return healed;
}

export async function getSectionHeadersSnapshot(): Promise<PublicSectionHeadersSnapshot> {
  return readPublicSnapshot(PUBLIC_KEYS.sectionHeaders, (a) => a.sectionHeaders);
}

export async function getPageCopySnapshot(): Promise<PublicPageCopySnapshot> {
  return readPublicSnapshot(PUBLIC_KEYS.pageCopy, (a) => a.pageCopy);
}

/** Story page rail + “also covered” from the home snapshot (1 extra get). */
export function homeRailFromSnapshot(home: PublicHomeSnapshot) {
  return {
    civic: home.civic.slice(0, 4),
    tonight: home.weekendEvents.slice(0, 4),
    also: home.around.slice(0, 5) as ClusteredStory[],
  };
}
