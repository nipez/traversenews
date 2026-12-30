/**
 * Recurring local event results — thin hub for originals tagged as
 * `event_result` (e.g. Iceman Cometh finish stories).
 *
 * Public /results reads a prebuilt snapshot only. Never scans the full
 * story archive on a visitor GET.
 */

import type { OriginalDraft, Story } from "@/lib/types";

export type EventResultCard = {
  slug: string;
  title: string;
  dek: string;
  url: string;
  published_at: string;
  event_name: string;
  /** URL-safe anchor for /results#… */
  event_key: string;
};

export type EventResultGroup = {
  event_name: string;
  event_key: string;
  stories: EventResultCard[];
};

export type PublicResultsSnapshot = {
  v: 1;
  captured_at: string;
  /** Newest story first within each group; groups by latest story. */
  groups: EventResultGroup[];
  /** Flat newest-first list (same cards, no bodies). */
  stories: EventResultCard[];
};

/** Stable key for anchors / grouping. */
export function eventResultKey(eventName: string): string {
  return eventName
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function normalizeEventName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return null;
  return name.slice(0, 80);
}

/** Recurring local classics — title match when Desk tags are missing. */
const EVENT_RESULT_TITLE_HINTS: Array<{ re: RegExp; name: string }> = [
  { re: /\biceman\b/i, name: "Iceman Cometh" },
  { re: /\bbayshore\b/i, name: "Bayshore Marathon" },
  { re: /\bnational cherry festival\b/i, name: "National Cherry Festival" },
];

export function inferEventNameFromTitle(title: string): string | null {
  const t = title.trim();
  if (!t) return null;
  for (const hint of EVENT_RESULT_TITLE_HINTS) {
    if (hint.re.test(t)) return hint.name;
  }
  return null;
}

export function eventResultNameForStory(
  story: Pick<Story, "event_result" | "event_name" | "title">,
): string | null {
  const tagged = normalizeEventName(story.event_name);
  if (story.event_result && tagged) return tagged;
  return inferEventNameFromTitle(story.title ?? "");
}

export function isEventResultStory(
  story: Pick<
    Story,
    "is_original" | "event_result" | "event_name" | "slug" | "title"
  >,
): boolean {
  if (!story.is_original) return false;
  if (!story.slug?.trim()) return false;
  return Boolean(eventResultNameForStory(story));
}

export function eventResultFieldsFromDraft(draft: OriginalDraft): {
  event_result: boolean;
  event_name: string | null;
} {
  const name = normalizeEventName(draft.event_name);
  const flagged = draft.event_result === true && Boolean(name);
  return {
    event_result: flagged,
    event_name: flagged ? name : null,
  };
}

/**
 * Build thin results cards from published originals already in memory
 * (call from snapshot rebuild — not from a public route that loads the store).
 */
export function buildEventResultCards(
  stories: Story[],
  opts?: { origin?: string },
): EventResultCard[] {
  const origin = (opts?.origin ?? "").replace(/\/$/, "");
  const cards: EventResultCard[] = [];
  for (const story of stories) {
    if (!isEventResultStory(story)) continue;
    const event_name = eventResultNameForStory(story)!;
    const slug = story.slug!.trim();
    const url =
      story.url?.trim() ||
      (origin ? `${origin}/story/${slug}` : `/story/${slug}`);
    cards.push({
      slug,
      title: story.title,
      dek: story.dek,
      url,
      published_at: story.published_at,
      event_name,
      event_key: eventResultKey(event_name),
    });
  }
  return cards.sort((a, b) =>
    b.published_at.localeCompare(a.published_at),
  );
}

export function groupEventResultCards(
  cards: EventResultCard[],
): EventResultGroup[] {
  const byKey = new Map<string, EventResultGroup>();
  for (const card of cards) {
    const existing = byKey.get(card.event_key);
    if (existing) {
      existing.stories.push(card);
      continue;
    }
    byKey.set(card.event_key, {
      event_name: card.event_name,
      event_key: card.event_key,
      stories: [card],
    });
  }
  return [...byKey.values()].sort((a, b) => {
    const aLatest = a.stories[0]?.published_at ?? "";
    const bLatest = b.stories[0]?.published_at ?? "";
    return bLatest.localeCompare(aLatest);
  });
}

export function buildResultsSnapshotFromStories(
  stories: Story[],
  at = new Date(),
  opts?: { origin?: string },
): PublicResultsSnapshot {
  const list = buildEventResultCards(stories, opts);
  return {
    v: 1,
    captured_at: at.toISOString(),
    stories: list,
    groups: groupEventResultCards(list),
  };
}

/** Empty thin results hub — safe public fallback (never invents stories). */
export function emptyResultsSnapshot(at = new Date()): PublicResultsSnapshot {
  return {
    v: 1,
    captured_at: at.toISOString(),
    stories: [],
    groups: [],
  };
}

/**
 * Build results from thin public originals cards (no story bodies, no
 * app_data). Used to heal a cold `public:results:v1` on GET without a
 * full-store rebuild.
 */
export function buildResultsSnapshotFromOriginalCards(
  cards: Array<{
    slug: string;
    title: string;
    dek: string;
    url: string;
    published_at: string;
    event_result?: boolean;
    event_name?: string | null;
    is_original?: boolean;
  }>,
  at = new Date(),
): PublicResultsSnapshot {
  const list: EventResultCard[] = [];
  for (const card of cards) {
    const event_name = eventResultNameForStory({
      event_result: card.event_result,
      event_name: card.event_name,
      title: card.title,
    });
    if (!event_name) continue;
    const slug = card.slug?.trim();
    if (!slug) continue;
    list.push({
      slug,
      title: card.title,
      dek: card.dek,
      url: card.url,
      published_at: card.published_at,
      event_name,
      event_key: eventResultKey(event_name),
    });
  }
  list.sort((a, b) => b.published_at.localeCompare(a.published_at));
  return {
    v: 1,
    captured_at: at.toISOString(),
    stories: list,
    groups: groupEventResultCards(list),
  };
}
