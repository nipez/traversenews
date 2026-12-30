import { isAlertSourceId } from "@/lib/alerts";
import { selectThisWeekAthletics } from "@/lib/athletics";
import { detroitDayKey } from "@/lib/dates";
import {
  dedupeEvents,
  isCivicEvent,
  isHsAthleticsEventSource,
} from "@/lib/events";
import { selectUpcomingSchoolDays } from "@/lib/schools";
import { siteWordmark } from "@/lib/sites";
import type {
  AppData,
  AthleticsGame,
  EventItem,
  SchoolCalendarItem,
  Story,
} from "@/lib/types";

export type SearchHit = {
  id: string;
  title: string;
  dek: string;
  href: string;
  meta?: string;
  /** Publication or event date for display, e.g. "Dec 28, 2026". */
  date?: string;
  external: boolean;
};

export type SearchResults = {
  q: string;
  stories: SearchHit[];
  events: SearchHit[];
  civic: SearchHit[];
  schools: SearchHit[];
  sports: SearchHit[];
  alerts: SearchHit[];
};

/** Cap each result group so a query cannot dump the whole pull. */
export const SEARCH_GROUP_CAP = 10;
const ALERT_GROUP_CAP = 10;
const DEK_MAX = 160;

function norm(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

function matches(haystack: string, q: string): boolean {
  if (!q) return false;
  return norm(haystack).includes(q);
}

function storyHref(story: Story): { href: string; external: boolean } {
  if (story.is_original && story.slug) {
    return { href: `/story/${story.slug}`, external: false };
  }
  return { href: story.url, external: true };
}

/**
 * Truncate at a word boundary. Never cuts mid-word.
 * Appends an ellipsis when the string is shortened.
 */
export function truncateAtWord(text: string, maxLen: number): string {
  const raw = (text ?? "").replace(/\s+/g, " ").trim();
  if (!raw || maxLen <= 0) return "";
  if (raw.length <= maxLen) return raw;

  const window = raw.slice(0, maxLen);
  const lastSpace = window.lastIndexOf(" ");
  if (lastSpace > 0) {
    return `${window.slice(0, lastSpace).replace(/[.,;:!?]+$/, "")}…`;
  }

  // No boundary inside maxLen: keep the first whole word rather than slicing it.
  const firstSpace = raw.indexOf(" ");
  if (firstSpace === -1) return raw;
  return `${raw.slice(0, firstSpace)}…`;
}

/** Canonical URL + Detroit day when a URL is present; else title + source + place + day. */
export function eventSearchCollapseKey(event: EventItem): string {
  const url = (event.url ?? "").trim().toLowerCase().replace(/\/+$/, "");
  const day = detroitDayKey(event.starts_at);
  if (url) return `url:${url}|${day}`;
  return `tps:${norm(event.title)}|${event.source_id}|${norm(event.place)}|${day}`;
}

/** Short date label with year, e.g. "Dec 28, 2026". Never invents a clock. */
export function formatSearchDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Detroit",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

function isPastDay(iso: string, now: Date): boolean {
  return detroitDayKey(iso) < detroitDayKey(now);
}

function matchQuality(haystacks: string[], q: string): number {
  let best = 0;
  for (const raw of haystacks) {
    const h = norm(raw);
    if (!h) continue;
    if (h === q) best = Math.max(best, 120);
    else if (h.startsWith(q)) best = Math.max(best, 100);
    else if (h.includes(` ${q}`) || h.includes(`${q} `) || h.includes(q)) {
      best = Math.max(best, h.includes(q) && h.split(" ").includes(q) ? 90 : 70);
    }
  }
  return best;
}

/** Heavy recency: a December story outranks a September story with the same match. */
function recencyScore(iso: string, now: Date): number {
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return 0;
  const days = Math.max(0, (now.getTime() - ms) / 86_400_000);
  return 200 * Math.exp(-days / 10);
}

function storyScore(story: Story, q: string, now: Date): number {
  const titleQ = matchQuality([story.title ?? ""], q);
  const dekQ = titleQ > 0 ? 0 : matchQuality([story.dek ?? ""], q) * 0.45;
  return titleQ + dekQ + recencyScore(story.published_at, now);
}

/**
 * Collapse true duplicate listings that share a URL (or title+source+place)
 * AND the same Detroit calendar day. Distinct dates stay distinct results.
 */
export function collapseEventSearchHits(
  matched: EventItem[],
  sourceName: (id: string) => string,
  now = new Date(),
): SearchHit[] {
  const groups = new Map<string, EventItem[]>();
  for (const event of matched) {
    const key = eventSearchCollapseKey(event);
    const list = groups.get(key) ?? [];
    list.push(event);
    groups.set(key, list);
  }

  const hits: Array<SearchHit & { starts_at: string; past: boolean }> = [];

  for (const group of groups.values()) {
    group.sort(
      (a, b) =>
        new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime(),
    );
    const primary =
      group.find((e) => (e.place ?? "").trim().length > 0) ?? group[0];
    hits.push(eventHit(primary, sourceName, now));
  }

  return sortEventHits(hits).map(({ starts_at: _s, past: _p, ...hit }) => hit);
}

function eventHit(
  event: EventItem,
  sourceName: (id: string) => string,
  now: Date,
): SearchHit & { starts_at: string; past: boolean } {
  const past = isPastDay(event.starts_at, now);
  const place = event.place?.trim() || "";
  const date = formatSearchDate(event.starts_at);
  const dekParts = [place, past ? "Past" : ""].filter(Boolean);
  return {
    id: event.id,
    title: event.title,
    dek: truncateAtWord(dekParts.join(" · "), DEK_MAX),
    href: event.url || "/events",
    meta: sourceName(event.source_id) || undefined,
    date: date || undefined,
    external: Boolean(event.url),
    starts_at: event.starts_at,
    past,
  };
}

function sortEventHits<T extends { starts_at: string; past: boolean }>(
  hits: T[],
): T[] {
  const upcoming = hits
    .filter((h) => !h.past)
    .sort(
      (a, b) =>
        new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime(),
    );
  const past = hits
    .filter((h) => h.past)
    .sort(
      (a, b) =>
        new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime(),
    );
  return [...upcoming, ...past];
}

/** One civic meeting + date = one result. Never merge dates under a shared title. */
function civicHitsFromMatches(
  matched: EventItem[],
  sourceName: (id: string) => string,
  now: Date,
): SearchHit[] {
  const hits = matched.map((event) => {
    const hit = eventHit(event, sourceName, now);
    return {
      ...hit,
      href: event.url || "/civic",
    };
  });
  return sortEventHits(hits).map(({ starts_at: _s, past: _p, ...hit }) => hit);
}

/**
 * Search live AppData only (titles, deks, places). Case-insensitive.
 * Never invents hits. Never scrapes Visit TC at query time.
 */
export function searchAppData(
  data: AppData,
  rawQuery: string,
  now = new Date(),
): SearchResults {
  const q = norm(rawQuery);
  const empty: SearchResults = {
    q: rawQuery.trim(),
    stories: [],
    events: [],
    civic: [],
    schools: [],
    sports: [],
    alerts: [],
  };
  if (!q || q.length < 2) return empty;

  const sourceName = (id: string) =>
    data.sources.find((s) => s.id === id)?.name ?? "";

  const storyRows: Array<{ hit: SearchHit; score: number }> = [];
  const alertRows: Array<{ hit: SearchHit; score: number }> = [];

  for (const story of data.stories) {
    const title = story.title ?? "";
    const dek = story.dek ?? "";
    if (!matches(title, q) && !matches(dek, q)) continue;

    const { href, external } = storyHref(story);
    const hit: SearchHit = {
      id: story.id,
      title,
      dek: truncateAtWord(dek, DEK_MAX),
      href,
      meta:
        sourceName(story.source_id) ||
        (story.is_original ? siteWordmark() : undefined),
      date: formatSearchDate(story.published_at) || undefined,
      external,
    };
    const score = storyScore(story, q, now);

    if (!story.is_original && isAlertSourceId(story.source_id)) {
      alertRows.push({ hit, score });
    } else {
      // Originals + Around the bay wire (not inventing; only stored rows).
      storyRows.push({ hit, score });
    }
  }

  storyRows.sort((a, b) => b.score - a.score);
  alertRows.sort((a, b) => b.score - a.score);

  const eventMatches: EventItem[] = [];
  const civicMatches: EventItem[] = [];
  for (const event of dedupeEvents(data.events)) {
    if (isHsAthleticsEventSource(event.source_id)) continue;
    const title = event.title ?? "";
    const place = event.place ?? "";
    if (!matches(title, q) && !matches(place, q)) continue;

    if (isCivicEvent(event, data.sources)) civicMatches.push(event);
    else eventMatches.push(event);
  }

  const events = collapseEventSearchHits(eventMatches, sourceName, now);
  const civic = civicHitsFromMatches(civicMatches, sourceName, now);

  const schools: SearchHit[] = [];
  for (const item of selectUpcomingSchoolDays(data.schools ?? [], now)) {
    const title = item.title ?? "";
    const place = item.place ?? "";
    const district = item.district ?? "";
    if (!matches(title, q) && !matches(place, q) && !matches(district, q)) {
      continue;
    }
    schools.push(schoolHit(item));
  }

  const sports: SearchHit[] = [];
  for (const game of selectThisWeekAthletics(data.athletics ?? [], now)) {
    const title = game.title ?? "";
    const place = game.place ?? "";
    const school = game.school ?? "";
    if (!matches(title, q) && !matches(place, q) && !matches(school, q)) {
      continue;
    }
    sports.push(sportsHit(game));
  }

  return {
    q: rawQuery.trim(),
    stories: storyRows.slice(0, SEARCH_GROUP_CAP).map((r) => r.hit),
    events: events.slice(0, SEARCH_GROUP_CAP),
    civic: civic.slice(0, SEARCH_GROUP_CAP),
    schools: schools.slice(0, SEARCH_GROUP_CAP),
    sports: sports.slice(0, SEARCH_GROUP_CAP),
    alerts: alertRows.slice(0, ALERT_GROUP_CAP).map((r) => r.hit),
  };
}

function schoolHit(item: SchoolCalendarItem): SearchHit {
  return {
    id: item.id,
    title: item.title,
    dek: truncateAtWord(
      [item.district, item.place].filter(Boolean).join(" · "),
      DEK_MAX,
    ),
    href: item.url || "/schools",
    meta: item.district,
    date: formatSearchDate(item.starts_at) || undefined,
    external: Boolean(item.url),
  };
}

function sportsHit(game: AthleticsGame): SearchHit {
  return {
    id: game.id,
    title: game.title,
    dek: truncateAtWord(
      [game.school, game.place].filter(Boolean).join(" · "),
      DEK_MAX,
    ),
    href: game.url || "/sports",
    meta: game.school,
    date: formatSearchDate(game.starts_at) || undefined,
    external: Boolean(game.url),
  };
}

export function searchHasAny(results: SearchResults): boolean {
  return (
    results.stories.length +
      results.events.length +
      results.civic.length +
      results.schools.length +
      results.sports.length +
      results.alerts.length >
    0
  );
}
