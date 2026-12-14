import type { AppData, EditionSnapshot, EditionStoryCard, Story } from "@/lib/types";
import { sanitizeStoredAthletics } from "@/lib/athletics";
import { sanitizeStoredSchools } from "@/lib/schools";
import { sanitizeStoredShows } from "@/lib/shows";
import { sanitizeStoredEvents } from "@/lib/events";
import {
  getPublicOriginalByline,
  PUBLIC_ORIGINAL_BYLINE,
} from "@/lib/originals";
import { sanitizePublicText } from "@/lib/text-encoding";

/** Invented seed copy that must never appear as reporting. See README → Editorial. */
export const BANNED_ORIGINAL_SLUGS = new Set([
  "center-road-fix-list",
  "boardman-overnight-parking",
  "food-wine-last-days",
  "bata-alert-cutover",
]);

/**
 * Real reporting Nick unpublished — never auto-publish, never homepage-lead,
 * never list on /story. Separate from BANNED_ORIGINAL_SLUGS (invented seeds).
 * Stale-isolate saveStore write-back can still flap KV; this set is the durable kill.
 */
export const KILLED_ORIGINAL_SLUGS = new Set([
  "center-road-seeburger",
]);

export const BANNED_STORY_IDS = new Set([
  "story_center_road",
  "story_boardman",
  "story_food_wine",
  "story_bata_cutover",
  "story_seed_bat",
  "story_seed_bat_ticker",
  "story_seed_crash",
  "story_seed_ipr",
  "story_seed_hub",
  "story_seed_detour",
  "story_seed_more_1",
  "story_seed_more_2",
  "story_seed_more_3",
]);

/** Invented seed calendar rows that were never from ICS. */
export const BANNED_EVENT_IDS = new Set([
  "evt_foodwine",
  "evt_film",
  "evt_writers",
  "evt_city_study",
  "evt_road_comm",
  "evt_tcaps_board",
]);

/** Known invented titles (seed + archive cards) — match case-insensitive substring.
 * Keep these specific to fake seed copy — do not ban real Center Road / Peninsula reporting. */
const BANNED_TITLE_MARKERS = [
  "center road still on the fix list",
  "six years on the fix list",
  "boardman overnight",
  "food & wine",
  "food and wine",
  "bata alert cutover",
  "tcaps hub",
  "organizers say saturday night tastings",
];

const OUTLET_HOMEPAGES = new Set([
  "https://www.9and10news.com/",
  "https://www.9and10news.com",
  "https://www.traverseticker.com/",
  "https://www.traverseticker.com",
  "https://www.record-eagle.com/",
  "https://www.record-eagle.com",
  "https://www.interlochenpublicradio.org/",
  "https://www.interlochenpublicradio.org",
  "https://www.northernexpress.com/",
  "https://www.northernexpress.com",
]);

function normalizeUrl(url: string): string {
  return url.trim().replace(/\/$/, "");
}

function titleLooksInvented(title: string): boolean {
  const t = title.toLowerCase();
  return BANNED_TITLE_MARKERS.some((m) => t.includes(m));
}

export function isInventedStory(story: {
  id: string;
  is_original: boolean;
  slug: string | null;
  url: string;
  title?: string;
}): boolean {
  if (BANNED_STORY_IDS.has(story.id)) return true;
  if (story.is_original && story.slug && BANNED_ORIGINAL_SLUGS.has(story.slug)) {
    return true;
  }
  if (story.title && titleLooksInvented(story.title)) return true;
  if (!story.is_original) {
    const u = normalizeUrl(story.url);
    if (OUTLET_HOMEPAGES.has(u) || OUTLET_HOMEPAGES.has(`${u}/`)) return true;
  }
  return false;
}

export function isInventedEditionCard(card: EditionStoryCard): boolean {
  if (card.slug && BANNED_ORIGINAL_SLUGS.has(card.slug)) return true;
  if (titleLooksInvented(card.title)) return true;
  if (card.is_original && card.slug && BANNED_ORIGINAL_SLUGS.has(card.slug)) {
    return true;
  }
  // Fake "originals" sometimes archived without slug match — drop any original
  // that still carries banned title markers (handled above) or points at /story/
  // banned paths.
  if (card.url.includes("/story/")) {
    const slug = card.url.split("/story/")[1]?.split(/[?#]/)[0];
    if (slug && BANNED_ORIGINAL_SLUGS.has(slug)) return true;
  }
  if (!card.is_original) {
    const u = normalizeUrl(card.url);
    if (OUTLET_HOMEPAGES.has(u) || OUTLET_HOMEPAGES.has(`${u}/`)) return true;
  }
  return false;
}

/**
 * Strip invented originals and fake wire cards from live store + edition archive.
 * Returns whether anything was removed so callers can persist.
 */
export function scrubAppData(data: AppData): { data: AppData; changed: boolean } {
  let changed = false;
  const nextStories = data.stories.filter((s) => !isInventedStory(s));
  if (nextStories.length !== data.stories.length) {
    changed = true;
    data.stories = nextStories;
  }

  // Heal UTF-8-as-latin1 mojibake on titles/deks so homepage + letter rebuilds
  // pick up clean copy without waiting for the source to re-publish.
  data.stories = data.stories.map((s) => {
    const title = sanitizePublicText(s.title ?? "");
    const dek = sanitizePublicText(s.dek ?? "");
    const body =
      typeof s.body === "string" ? sanitizePublicText(s.body) : s.body;
    if (title === s.title && dek === s.dek && body === s.body) return s;
    changed = true;
    return { ...s, title, dek, body };
  });

  // Public originals never carry a staff name (Nick Perez, etc.).
  data.stories = data.stories.map((s) => {
    if (!s.is_original) return s;
    const byline = getPublicOriginalByline();
    if (s.byline === byline || s.byline === PUBLIC_ORIGINAL_BYLINE) return s;
    changed = true;
    return { ...s, byline };
  });

  const filtered = data.events.filter((e) => !BANNED_EVENT_IDS.has(e.id));
  const sanitized = sanitizeStoredEvents(filtered);
  const nextEvents = sanitized.events;
  if (sanitized.changed || nextEvents.length !== data.events.length) {
    changed = true;
    data.events = nextEvents;
  } else {
    // Same length and sanitize said unchanged — skip O(n log n) id-sort compare.
    data.events = nextEvents;
  }

  if (!Array.isArray(data.athletics)) {
    data.athletics = [];
    changed = true;
  } else {
    const ath = sanitizeStoredAthletics(data.athletics);
    if (ath.changed) {
      changed = true;
      data.athletics = ath.games;
    } else {
      data.athletics = ath.games;
    }
  }

  if (!Array.isArray(data.schools)) {
    data.schools = [];
    changed = true;
  } else {
    const sch = sanitizeStoredSchools(data.schools);
    if (sch.changed) {
      changed = true;
      data.schools = sch.items;
    } else {
      data.schools = sch.items;
    }
  }

  if (!Array.isArray(data.shows)) {
    data.shows = [];
    changed = true;
  } else {
    const sh = sanitizeStoredShows(data.shows);
    if (sh.changed) {
      changed = true;
      data.shows = sh.shows;
    } else {
      data.shows = sh.shows;
    }
  }

  if (!Array.isArray(data.email_editions)) {
    data.email_editions = [];
    changed = true;
  } else {
    data.email_editions = data.email_editions.map((ed) => {
      const next = scrubEmailEditionCopy(ed);
      if (next.changed) changed = true;
      return next.edition;
    });
  }

  data.editions = data.editions.map((ed) => {
    const scrubbed = scrubEdition(ed);
    if (scrubbed.changed) changed = true;
    return scrubbed.edition;
  });

  return { data, changed };
}

function scrubEmailEditionCopy(
  ed: AppData["email_editions"][number],
): { edition: AppData["email_editions"][number]; changed: boolean } {
  let changed = false;
  const fixStory = <T extends { title: string; dek: string }>(card: T): T => {
    const title = sanitizePublicText(card.title);
    const dek = sanitizePublicText(card.dek ?? "");
    if (title === card.title && dek === card.dek) return card;
    changed = true;
    return { ...card, title, dek };
  };
  const fixEvent = <T extends { title: string; place?: string | null }>(
    card: T,
  ): T => {
    const title = sanitizePublicText(card.title);
    const place =
      typeof card.place === "string"
        ? sanitizePublicText(card.place)
        : card.place;
    if (title === card.title && place === card.place) return card;
    changed = true;
    return { ...card, title, place };
  };
  const weather_line = ed.weather_line
    ? sanitizePublicText(ed.weather_line)
    : ed.weather_line;
  if (weather_line !== ed.weather_line) changed = true;
  const subject_override =
    typeof ed.subject_override === "string"
      ? sanitizePublicText(ed.subject_override)
      : ed.subject_override;
  if (subject_override !== ed.subject_override) changed = true;

  return {
    changed,
    edition: {
      ...ed,
      weather_line,
      subject_override,
      lead: ed.lead ? fixStory(ed.lead) : ed.lead,
      around: (ed.around ?? []).map((c) => fixStory(c)),
      alerts: (ed.alerts ?? []).map((c) => fixStory(c)),
      tonight: (ed.tonight ?? []).map((c) => fixEvent(c)),
      civic: (ed.civic ?? []).map((c) => fixEvent(c)),
      sports: (ed.sports ?? []).map((c) => fixEvent(c)),
      on_stage: (ed.on_stage ?? []).map((c) => fixEvent(c)),
      lead_locked: ed.lead_locked,
      around_locked: ed.around_locked,
    },
  };
}

function eventCardLooksInvented(title: string): boolean {
  const t = title.toLowerCase();
  return (
    t.includes("food & wine") ||
    t.includes("food and wine") ||
    t.includes("open-air film at clinch") ||
    t.includes("national writers series: evening conversation")
  );
}

function dedupeEditionEventCards(
  cards: EditionSnapshot["events"],
): EditionSnapshot["events"] {
  const byKey = new Map<string, EditionSnapshot["events"][number]>();
  for (const card of cards) {
    const key = [
      card.title.trim().toLowerCase(),
      card.starts_at.slice(0, 16),
      card.place.trim().toLowerCase(),
    ].join("|");
    if (!byKey.has(key)) byKey.set(key, card);
  }
  return Array.from(byKey.values());
}

function scrubEdition(edition: EditionSnapshot): {
  edition: EditionSnapshot;
  changed: boolean;
} {
  let changed = false;
  const hadInventedLead = Boolean(
    edition.lead && isInventedEditionCard(edition.lead),
  );
  let lead = edition.lead;
  if (hadInventedLead) {
    lead = null;
    changed = true;
  } else if (
    lead?.is_original &&
    lead.byline !== getPublicOriginalByline() &&
    lead.byline !== PUBLIC_ORIGINAL_BYLINE
  ) {
    lead = { ...lead, byline: getPublicOriginalByline() };
    changed = true;
  }

  let around = edition.around.filter((c) => !isInventedEditionCard(c));
  if (around.length !== edition.around.length) changed = true;

  // After dropping an invented lead, promote the first remaining real wire card.
  if (!lead && around.length > 0 && hadInventedLead) {
    lead = { ...around[0], is_original: false };
    around = around.slice(1);
    changed = true;
  }

  const healCard = <T extends { title: string; dek?: string }>(card: T): T => {
    const title = sanitizePublicText(card.title);
    const dek =
      typeof card.dek === "string" ? sanitizePublicText(card.dek) : card.dek;
    if (title === card.title && dek === card.dek) return card;
    changed = true;
    return { ...card, title, dek };
  };
  if (lead) lead = healCard(lead);
  around = around.map(healCard);

  const events = dedupeEditionEventCards(
    edition.events.filter((e) => !eventCardLooksInvented(e.title)),
  ).map((e) => {
    const title = sanitizePublicText(e.title);
    const place = sanitizePublicText(e.place ?? "");
    if (title === e.title && place === e.place) return e;
    changed = true;
    return { ...e, title, place };
  });
  const civic = dedupeEditionEventCards(
    edition.civic.filter((e) => !eventCardLooksInvented(e.title)),
  ).map((e) => {
    const title = sanitizePublicText(e.title);
    const place = sanitizePublicText(e.place ?? "");
    if (title === e.title && place === e.place) return e;
    changed = true;
    return { ...e, title, place };
  });
  if (events.length !== edition.events.length || civic.length !== edition.civic.length) {
    changed = true;
  }

  if (!changed) return { edition, changed: false };
  return {
    changed: true,
    edition: {
      ...edition,
      lead,
      around,
      events,
      civic,
      // Preserve Desk homepage lock when scrub only drops invented cards.
      around_locked: edition.around_locked,
    },
  };
}

export function isBannedOriginalSlug(slug: string | null | undefined): boolean {
  return Boolean(slug && BANNED_ORIGINAL_SLUGS.has(slug));
}

/** Nick unpublished; do not auto-publish or homepage-lead this slug. */
export function isKilledOriginalSlug(slug: string | null | undefined): boolean {
  return Boolean(slug && KILLED_ORIGINAL_SLUGS.has(slug));
}

/**
 * Extract `/story/{slug}` from a relative path or absolute public URL.
 * Returns null for external / non-story hrefs.
 */
export function storySlugFromHref(
  href: string | null | undefined,
): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed) return null;
  try {
    const path = trimmed.startsWith("/")
      ? trimmed.split(/[?#]/, 1)[0]
      : new URL(trimmed).pathname;
    const match = path.match(/^\/story\/([^/]+)\/?$/);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

/**
 * Whether an archive headline may link to an original. Uses the cached
 * originals snapshot (`bySlug`) — one cheap lookup, no store scan.
 * External / non-story hrefs stay linkable; unpublished + killed stay plain text.
 */
export function isLinkableOriginalHref(
  href: string | null | undefined,
  publishedBySlug: Record<string, unknown>,
): boolean {
  const slug = storySlugFromHref(href);
  if (!slug) return Boolean(href?.trim());
  return isLinkableOriginalSlug(slug, publishedBySlug);
}

export function isLinkableOriginalSlug(
  slug: string | null | undefined,
  publishedBySlug: Record<string, unknown>,
): boolean {
  if (!slug) return false;
  if (isKilledOriginalSlug(slug) || isBannedOriginalSlug(slug)) return false;
  return Object.prototype.hasOwnProperty.call(publishedBySlug, slug);
}

export function keepRealOriginals(stories: Story[]): Story[] {
  return stories.filter((s) => s.is_original && !isInventedStory(s));
}
