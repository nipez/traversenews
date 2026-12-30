import {
  detroitDayKey,
  detroitWallToUtc,
  isDateOnlyStartsAt,
  parseEventStartsAt,
} from "@/lib/dates";
import { shortHash } from "@/lib/events";
import { getSiteId } from "@/lib/sites";
import { ANN_ARBOR_SHOW_VENUES } from "@/lib/sites/ann-arbor/shows";
import { isShowSourceLane } from "@/lib/source-lanes";
import type { EmailEventCard, ShowListing, Source } from "@/lib/types";

/** Soft ceiling — grouped titles, not a 14-screen grid dump. */
export const MAX_STORED_SHOWS = 160;

/**
 * Cinema + playhouse sources for /shows.
 * Never land these as EventItems on What's on / Tonight.
 */
export const SHOW_SOURCE_IDS = new Set([
  "src_state_theatre",
  "src_bay_theatre",
  "src_elk_cinema",
  "src_amc_cherry",
  "src_oldtown",
  "src_city_opera",
  "src_alluvion",
  "src_theark",
  "src_marquee_shows",
  "src_ums_shows",
  "src_encore_shows",
]);

/**
 * Live performance venues for the morning letter “On stage” block.
 * Cinema showtimes (AMC, Bay, State, Elk, Marquee) stay off the letter.
 */
export const LIVE_SHOW_SOURCE_IDS = new Set([
  "src_oldtown",
  "src_city_opera",
  "src_alluvion",
  "src_theark",
  "src_ums_shows",
  "src_encore_shows",
]);

export function isShowSource(sourceId: string): boolean {
  return isShowSourceLane(undefined, sourceId);
}

export function isLiveShowSource(sourceId: string): boolean {
  return LIVE_SHOW_SOURCE_IDS.has(sourceId);
}

export type ShowVenueSlot = {
  source_id: string;
  name: string;
  homepage: string;
};

/** Stable venue order on /shows (empty-safe slots always render). */
export const SHOW_VENUES: readonly ShowVenueSlot[] = [
  {
    source_id: "src_state_theatre",
    name: "State Theatre / Bijou",
    homepage: "https://stateandbijou.org/",
  },
  {
    source_id: "src_bay_theatre",
    name: "The Bay Theatre",
    homepage: "https://thebaytheatre.org/",
  },
  {
    source_id: "src_elk_cinema",
    name: "Elk Rapids Cinema",
    homepage: "https://www.elkrapidscinema.com/",
  },
  {
    source_id: "src_amc_cherry",
    name: "AMC Cherry Blossom 14",
    homepage:
      "https://www.amctheatres.com/movie-theatres/traverse-city-mi/amc-cherry-blossom-14",
  },
  {
    source_id: "src_oldtown",
    name: "Old Town Playhouse",
    homepage: "https://www.oldtownplayhouse.com/",
  },
  {
    source_id: "src_city_opera",
    name: "City Opera House",
    homepage: "https://www.cityoperahouse.org/",
  },
  {
    source_id: "src_alluvion",
    name: "The Alluvion",
    homepage: "https://www.thealluvion.org/",
  },
] as const;

export function getShowVenues(): readonly ShowVenueSlot[] {
  return getSiteId() === "ann-arbor" ? ANN_ARBOR_SHOW_VENUES : SHOW_VENUES;
}

export function venueNameForSource(sourceId: string): string {
  return (
    getShowVenues().find((v) => v.source_id === sourceId)?.name ?? "Local venue"
  );
}

/**
 * Venue chip labels for /shows. Exact listing.venue strings only —
 * known SHOW_VENUES order first, then any extras (e.g. Milliken) A–Z.
 * Empty-slot venues with no listings are omitted.
 */
export function venuesPresentInListings(listings: ShowListing[]): string[] {
  const present = new Set<string>();
  for (const row of listings) {
    const name = row.venue.trim();
    if (name) present.add(name);
  }
  const ordered: string[] = [];
  for (const slot of getShowVenues()) {
    if (present.has(slot.name)) {
      ordered.push(slot.name);
      present.delete(slot.name);
    }
  }
  const rest = [...present].sort((a, b) => a.localeCompare(b));
  return [...ordered, ...rest];
}

export function stableShowId(sourceId: string, uid: string): string {
  return `show_${shortHash(`${sourceId}:${uid}`)}`;
}

/** Display title: straighten quotes, fix known venue typos. Never invents a title. */
export function normalizeShowTitle(title: string): string {
  let t = title.trim().replace(/\s+/g, " ");
  t = t.replace(/Kinglsey/gi, "Kingsley");
  t = t.replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"');
  t = t.replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'");
  const doubles = t.match(/"/g)?.length ?? 0;
  if (doubles === 1) {
    t = t.replace(/"/g, "");
  }
  t = t.replace(/\s+"/g, ' "').replace(/"\s+/g, '" ');
  return t.replace(/\s+/g, " ").trim();
}

function normalizeTitleKey(title: string): string {
  return normalizeShowTitle(title).toLowerCase();
}

/** Minutes from a printed clock like "3:30 PM" / "3:30pm". Null if unparsed. */
export function printedClockMinutes(label: string): number | null {
  const raw = label.trim().replace(/\s+/g, " ");
  const m = raw.match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])$/);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  const ap = m[3].toUpperCase();
  if (ap === "PM" && hour < 12) hour += 12;
  if (ap === "AM" && hour === 12) hour = 0;
  return hour * 60 + minute;
}

/** Sort source-printed clocks; never invents a time. */
export function sortPrintedShowTimes(times: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of times) {
    const trimmed = t.trim();
    const key = trimmed.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out.sort((a, b) => {
    const am = printedClockMinutes(a);
    const bm = printedClockMinutes(b);
    if (am == null && bm == null) return a.localeCompare(b);
    if (am == null) return 1;
    if (bm == null) return -1;
    return am - bm;
  });
}

function mergeTimes(a: string[], b: string[]): string[] {
  return sortPrintedShowTimes([...a, ...b]);
}

/**
 * One row per title + venue + Detroit day.
 * Merge same-day clocks only — do not mash Fri–Sun onto Friday.
 * Never invents clocks — only unions what sources already printed.
 */
export function dedupeShows(listings: ShowListing[]): ShowListing[] {
  const byKey = new Map<string, ShowListing>();
  for (const row of listings) {
    const key = `${row.source_id}|${normalizeTitleKey(row.title)}|${detroitDayKey(row.starts_at)}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        ...row,
        times: [...row.times],
      });
      continue;
    }
    const earlier =
      new Date(row.starts_at).getTime() < new Date(existing.starts_at).getTime()
        ? row
        : existing;
    const later =
      earlier === row ? existing : row;
    let ends_at = existing.ends_at ?? null;
    for (const candidate of [row.ends_at, existing.ends_at, later.starts_at]) {
      if (!candidate) continue;
      if (!ends_at || new Date(candidate).getTime() > new Date(ends_at).getTime()) {
        ends_at = candidate;
      }
    }
    byKey.set(key, {
      ...earlier,
      id: earlier.id,
      times: mergeTimes(existing.times, row.times),
      ends_at,
      url: earlier.url || row.url,
      time_unknown:
        earlier.time_unknown === true || row.time_unknown === true
          ? true
          : earlier.time_unknown,
    });
  }
  return Array.from(byKey.values()).sort(
    (a, b) =>
      new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime(),
  );
}

/**
 * Keep shows in their own array. Soft-cap preferring the near window.
 * Never invents listings — only drops.
 */
export function sanitizeStoredShows(listings: ShowListing[]): {
  shows: ShowListing[];
  changed: boolean;
} {
  const allowed = listings.filter((s) => {
    if (!SHOW_SOURCE_IDS.has(s.source_id)) return false;
    // UMS sometimes lists Royal Oak — outside the Washtenaw Shows rail.
    if (
      getSiteId() === "ann-arbor" &&
      /\broyal oak\b/i.test(s.venue)
    ) {
      return false;
    }
    return true;
  });
  const cleaned = allowed.map((s) => ({
    ...s,
    title: normalizeShowTitle(s.title),
    venue: s.venue.trim() || venueNameForSource(s.source_id),
    times: Array.isArray(s.times)
      ? s.times.map((t) => t.trim()).filter(Boolean)
      : [],
  }));
  let next = dedupeShows(cleaned);
  let changed =
    next.length !== listings.length ||
    next.map((s) => s.id).join(",") !== listings.map((s) => s.id).join(",");

  if (next.length > MAX_STORED_SHOWS) {
    const now = Date.now();
    const upcoming = next.filter(
      (s) => new Date(s.starts_at).getTime() >= now - 12 * 60 * 60 * 1000,
    );
    const past = next
      .filter((s) => new Date(s.starts_at).getTime() < now - 12 * 60 * 60 * 1000)
      .sort(
        (a, b) =>
          new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime(),
      );
    const room = Math.max(0, MAX_STORED_SHOWS - upcoming.length);
    const capped = dedupeShows([...upcoming, ...past.slice(0, room)]);
    // Overflow of upcoming-only rows must not flag dirty — nothing was dropped.
    if (
      capped.length !== next.length ||
      capped.map((s) => s.id).join(",") !== next.map((s) => s.id).join(",")
    ) {
      next = capped;
      changed = true;
    }
  }

  return { shows: next, changed };
}

/** Public /shows: keep now-playing + coming-up (past runs dropped). */
export function selectUpcomingShows(
  listings: ShowListing[],
  at = new Date(),
  horizonDays = 90,
): ShowListing[] {
  const start = at.getTime() - 12 * 60 * 60 * 1000;
  const end = at.getTime() + horizonDays * 24 * 60 * 60 * 1000;
  return sanitizeStoredShows(listings)
    .shows.filter((s) => {
      const t = new Date(s.starts_at).getTime();
      if (Number.isNaN(t)) return false;
      const endT = s.ends_at ? new Date(s.ends_at).getTime() : t;
      // Still running if ends_at is in the future, even if starts_at was earlier.
      const activeEnd = Number.isNaN(endT) ? t : Math.max(t, endT);
      return activeEnd >= start && t <= end;
    })
    .sort(
      (a, b) =>
        new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime(),
    );
}

/** Minutes from a printed clock, including “Fri 7:00 PM” labels. */
function clockMinutesFromLabel(label: string): number | null {
  const direct = printedClockMinutes(label.trim());
  if (direct != null) return direct;
  const m = label
    .trim()
    .match(/(\d{1,2})(?::(\d{2}))?\s*([AaPp])\.?\s*[Mm]\.?/);
  if (!m) return null;
  let hour = Number(m[1]) % 12;
  const minute = m[2] ? Number(m[2]) : 0;
  if (m[3].toLowerCase() === "p") hour += 12;
  if (m[3].toLowerCase() === "a" && Number(m[1]) === 12) hour = 0;
  return hour * 60 + minute;
}

/**
 * Letter card for a live show. Applies a source-printed clock when present;
 * never invents noon for date-only rows.
 */
export function showListingToLetterCard(show: ShowListing): EmailEventCard {
  const day = detroitDayKey(show.starts_at);
  const [year, month, dayNum] = day.split("-").map(Number);
  let starts_at = show.starts_at;
  let time_unknown = Boolean(show.time_unknown);

  let clockMins: number | null = null;
  for (const label of show.times ?? []) {
    clockMins = clockMinutesFromLabel(label);
    if (clockMins != null) break;
  }
  if (clockMins != null && year && month && dayNum) {
    starts_at = detroitWallToUtc(
      year,
      month,
      dayNum,
      Math.floor(clockMins / 60),
      clockMins % 60,
    ).toISOString();
    time_unknown = false;
  }

  const card: EmailEventCard = {
    title: show.title,
    starts_at,
    place: show.venue.trim() || venueNameForSource(show.source_id),
    url: show.url,
  };
  if (time_unknown) card.time_unknown = true;
  return card;
}

/**
 * Upcoming live performances for the morning letter (not cinema showtimes).
 * Chronological, capped, max a few per venue — empty when nothing is on.
 */
export function selectOnStageShows(
  listings: ShowListing[],
  options: {
    now?: Date;
    limit?: number;
    horizonDays?: number;
    maxPerSource?: number;
  } = {},
): ShowListing[] {
  const at = options.now ?? new Date();
  const limit = options.limit ?? 4;
  const horizonDays = options.horizonDays ?? 7;
  const maxPerSource = options.maxPerSource ?? 2;
  const upcoming = selectUpcomingShows(listings, at, horizonDays).filter((s) =>
    isLiveShowSource(s.source_id),
  );
  const perSource = new Map<string, number>();
  const out: ShowListing[] = [];
  for (const show of upcoming) {
    const count = perSource.get(show.source_id) ?? 0;
    if (count >= maxPerSource) continue;
    perSource.set(show.source_id, count + 1);
    out.push(show);
    if (out.length >= limit) break;
  }
  return out;
}

export type ShowImportRow = {
  title: string;
  /** ISO or YYYY-MM-DD. Naive datetimes = America/Detroit. */
  starts_at?: string;
  ends_at?: string | null;
  /** Clock labels as printed — never invent when omitted. */
  times?: string[];
  venue?: string;
  url?: string | null;
  source_id?: string;
};

export type ShowImportResult = {
  imported: ShowListing[];
  source_ids: string[];
  skipped: Array<{ index: number; reason: string }>;
};

/**
 * Normalize browser-pulled show rows for Desk import.
 * Never invents titles or times — invalid rows are skipped.
 */
export function normalizeImportedShows(
  rows: ShowImportRow[],
  sources: Source[],
  defaultSourceId = "src_amc_cherry",
): ShowImportResult {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const imported: ShowListing[] = [];
  const skipped: ShowImportResult["skipped"] = [];
  const sourceIds = new Set<string>();

  rows.forEach((row, index) => {
    const title =
      typeof row.title === "string" ? normalizeShowTitle(row.title) : "";
    if (!title) {
      skipped.push({ index, reason: "Missing title" });
      return;
    }

    const sourceId =
      (typeof row.source_id === "string" && row.source_id.trim()) ||
      defaultSourceId;
    if (!byId.has(sourceId)) {
      skipped.push({ index, reason: `Unknown source_id: ${sourceId}` });
      return;
    }
    if (!isShowSource(sourceId)) {
      skipped.push({
        index,
        reason:
          "Not a Shows venue source — use /api/desk/events/import for nights out",
      });
      return;
    }

    const startsRaw =
      typeof row.starts_at === "string" ? row.starts_at.trim() : "";
    if (!startsRaw) {
      skipped.push({
        index,
        reason: "Missing starts_at (date or datetime from the source page)",
      });
      return;
    }
    const starts = parseEventStartsAt(startsRaw);
    if (!starts) {
      skipped.push({ index, reason: `Unparseable starts_at: ${startsRaw}` });
      return;
    }
    const timeUnknown = isDateOnlyStartsAt(startsRaw);

    let ends_at: string | null = null;
    if (typeof row.ends_at === "string" && row.ends_at.trim()) {
      const ends = parseEventStartsAt(row.ends_at.trim());
      if (ends) ends_at = ends.toISOString();
    }

    const times = sortPrintedShowTimes(
      Array.isArray(row.times)
        ? row.times
            .filter((t): t is string => typeof t === "string")
            .map((t) => t.trim())
            .filter(Boolean)
        : [],
    );

    const venue =
      (typeof row.venue === "string" && row.venue.trim()) ||
      venueNameForSource(sourceId);
    const url =
      typeof row.url === "string" && row.url.trim() ? row.url.trim() : null;

    const uid = `${normalizeTitleKey(title)}|${detroitDayKey(starts)}`;

    const listing: ShowListing = {
      id: stableShowId(sourceId, uid),
      title,
      venue,
      starts_at: starts.toISOString(),
      ends_at,
      times,
      url,
      source_id: sourceId,
    };
    if (timeUnknown || times.length === 0) listing.time_unknown = true;

    imported.push(listing);
    sourceIds.add(sourceId);
  });

  return {
    imported: dedupeShows(imported),
    source_ids: [...sourceIds],
    skipped,
  };
}

export const CINEMA_SHOW_SOURCE_IDS = new Set([
  "src_state_theatre",
  "src_bay_theatre",
  "src_elk_cinema",
  "src_amc_cherry",
  "src_marquee_shows",
]);

export function isCinemaShowSource(sourceId: string): boolean {
  return CINEMA_SHOW_SOURCE_IDS.has(sourceId);
}

export type CollapsedShowRun = ShowListing & {
  run_end_at: string;
};

/**
 * One row per title + venue across consecutive Detroit days.
 * Daily movie grids collapse to a date range; clocks stay on the first day.
 */
export function collapseShowRuns(listings: ShowListing[]): CollapsedShowRun[] {
  const sorted = [...listings].sort((a, b) => {
    const title = normalizeTitleKey(a.title).localeCompare(
      normalizeTitleKey(b.title),
    );
    if (title !== 0) return title;
    const venue = a.venue.localeCompare(b.venue);
    if (venue !== 0) return venue;
    return new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime();
  });

  const runs: CollapsedShowRun[] = [];
  for (const row of sorted) {
    const last = runs[runs.length - 1];
    const day = detroitDayKey(row.starts_at);
    if (
      last &&
      last.source_id === row.source_id &&
      normalizeTitleKey(last.title) === normalizeTitleKey(row.title) &&
      last.venue === row.venue
    ) {
      const lastEnd = detroitDayKey(last.run_end_at);
      const next = addUtcDays(lastEnd, 1);
      if (day === lastEnd || day === next) {
        last.run_end_at = row.ends_at || row.starts_at;
        last.ends_at = last.run_end_at;
        last.times = mergeTimes(last.times, row.times);
        continue;
      }
    }
    runs.push({
      ...row,
      title: normalizeShowTitle(row.title),
      times: [...row.times],
      run_end_at: row.ends_at || row.starts_at,
    });
  }

  return runs.sort(
    (a, b) =>
      new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime(),
  );
}

function addUtcDays(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  const utc = Date.UTC(y, (m ?? 1) - 1, (d ?? 1) + days);
  const dt = new Date(utc);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export type PublicShowVenueGroup = {
  source_id: string;
  name: string;
  homepage: string;
  listings: ShowListing[];
};

/** Always return every venue slot; listings may be empty. */
export function groupShowsByVenue(
  listings: ShowListing[],
  at = new Date(),
): PublicShowVenueGroup[] {
  const upcoming = selectUpcomingShows(listings, at);
  return getShowVenues().map((venue) => ({
    ...venue,
    listings: upcoming.filter((s) => s.source_id === venue.source_id),
  }));
}
