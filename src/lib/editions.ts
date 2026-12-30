import {
  isBannedOriginalSlug,
  isKilledOriginalSlug,
} from "@/lib/data/scrub";
import {
  BAY_AROUND_MAX,
  HOME_AROUND_TARGET_MAX,
  selectHomeAroundTheBay,
} from "@/lib/email-editions";
import {
  dedupeEvents,
  eventInUpcomingWindow,
  isCivicEvent,
  selectTonightEvents,
} from "@/lib/events";
import { getPublicOriginalByline } from "@/lib/originals";
import { siteWordmark } from "@/lib/sites";
import { clusterStories } from "@/lib/pull/cluster";
import type {
  AppData,
  ClusteredStory,
  EditionEventCard,
  EditionSnapshot,
  EditionStoryCard,
  EventItem,
  Story,
} from "@/lib/types";

export { BAY_AROUND_MAX };

const DETROIT = "America/Detroit";

/** Calendar date YYYY-MM-DD in America/Detroit. */
export function detroitDateKey(at = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DETROIT,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

export function formatEditionLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const utc = new Date(Date.UTC(y, m - 1, d, 17, 0, 0));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: DETROIT,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(utc);
}

function civicForEdition(
  events: EventItem[],
  sources: { id: string; beat_id: string }[],
  nowMs: number,
): EventItem[] {
  const now = new Date(nowMs);
  return dedupeEvents(events)
    .filter((e) => isCivicEvent(e, sources))
    .filter((e) => eventInUpcomingWindow(e, now));
}

function toStoryCard(
  item: ClusteredStory | Story,
  sourcesFallback?: string[],
): EditionStoryCard {
  const sources =
    "sources" in item && Array.isArray(item.sources)
      ? item.sources.map((s) => s.name)
      : sourcesFallback ?? [siteWordmark()];
  return {
    title: item.title,
    dek: item.dek,
    url: item.url,
    published_at: item.published_at,
    sources,
    byline: item.is_original ? getPublicOriginalByline() : item.byline,
    slug: item.slug,
    is_original: item.is_original,
  };
}

function toEventCard(e: {
  title: string;
  starts_at: string;
  place: string;
  url: string | null;
}): EditionEventCard {
  return {
    title: e.title,
    starts_at: e.starts_at,
    place: e.place,
    url: e.url,
  };
}

function normalizeCardUrl(url: string | null | undefined): string {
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
  const want = normalizeCardUrl(url);
  if (!want) return undefined;
  return (
    clusters.find((c) => c.url === url) ??
    clusters.find((c) => normalizeCardUrl(c.url) === want)
  );
}

function validPublishedAt(iso: string | null | undefined): string | null {
  if (!iso?.trim()) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/** Homepage-mixer seed card → edition Around card (enrich from clusters). */
function toStoryCardFromHomeSeed(
  card: { title: string; dek: string; url: string; sources: string[] },
  clusters: ClusteredStory[],
  fallbackPublishedAt: string,
): EditionStoryCard {
  const byUrl = findClusterByUrl(clusters, card.url);
  if (byUrl) {
    return {
      ...toStoryCard(byUrl),
      title: card.title,
      dek: card.dek,
      published_at:
        validPublishedAt(byUrl.published_at) || fallbackPublishedAt,
    };
  }
  return {
    title: card.title,
    dek: card.dek,
    url: card.url,
    published_at: fallbackPublishedAt,
    sources: card.sources,
    byline: null,
    slug: null,
    is_original: false,
  };
}

function publicEditionLead(
  clusters: ClusteredStory[],
): ClusteredStory | null {
  const originals = clusters.filter((c) => {
    if (!c.is_original) return false;
    const slug = c.slug?.trim();
    if (slug && isKilledOriginalSlug(slug)) return false;
    if (slug && isBannedOriginalSlug(slug)) return false;
    return true;
  });
  return originals[0] ?? null;
}

/**
 * Build the clustered homepage payload for an edition snapshot.
 * Uses `at` for the Detroit date key and for tonight/civic time windows.
 * When around_locked + around are set, keep Desk’s bay slate; other sections
 * still rebuild. Unlocked Around uses the same homepage mixer
 * (`selectHomeAroundTheBay`: letter seed, hard news, no crime/fire).
 */
export function buildEditionSnapshot(
  data: AppData,
  at = new Date(),
  options: {
    around?: EditionStoryCard[] | null;
    around_locked?: boolean;
  } = {},
): EditionSnapshot {
  const clusters = clusterStories(data.stories, data.sources);
  const leadCluster = publicEditionLead(clusters);
  // Drop every card that already ran in a past letter or homepage edition.
  // Staff originals only for the lead — never invent a lead or promote wire
  // into it. Keep today’s original even if the same piece also ran yesterday.
  const aroundLocked = Boolean(
    options.around_locked && Array.isArray(options.around),
  );
  const capturedAt = at.toISOString();
  const around = aroundLocked
    ? options.around!.slice(0, BAY_AROUND_MAX)
    : (() => {
        const { seeded, backfill } = selectHomeAroundTheBay(
          clusters,
          data.editions,
          data.email_editions,
          at,
          {
            homepageLeadUrl: leadCluster?.url ?? null,
            maxUpNorth: 3,
          },
        );
        return [
          ...seeded.map((card) =>
            toStoryCardFromHomeSeed(card, clusters, capturedAt),
          ),
          ...backfill.map((c) => toStoryCard(c)),
        ].slice(0, HOME_AROUND_TARGET_MAX);
      })();

  const weekendEvents = selectTonightEvents(data.events, data.sources, {
    now: at,
    limit: 6,
    horizonDays: 5,
    maxPerSource: 3,
    timedOnly: true,
  });

  const civic = civicForEdition(data.events, data.sources, at.getTime()).slice(
    0,
    6,
  );

  return {
    date: detroitDateKey(at),
    captured_at: at.toISOString(),
    lead: leadCluster
      ? toStoryCard(leadCluster, [siteWordmark()])
      : null,
    around,
    events: weekendEvents.map(toEventCard),
    civic: civic.map(toEventCard),
    around_locked: aroundLocked || undefined,
  };
}

/**
 * Soft ceiling so the homepage edition archive cannot balloon app_data /
 * follow-up matching forever. Matches MAX_EMAIL_EDITIONS and the sitemap cap.
 */
export const MAX_EDITIONS = 90;

export function upsertEdition(
  editions: EditionSnapshot[],
  snapshot: EditionSnapshot,
): EditionSnapshot[] {
  const next = editions.filter((e) => e.date !== snapshot.date);
  next.push(snapshot);
  next.sort((a, b) => b.date.localeCompare(a.date));
  return next.slice(0, MAX_EDITIONS);
}

export function isValidEditionDate(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date);
}
