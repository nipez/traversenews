/**
 * Today’s school closings / delays / snow days for /schools.
 *
 * Desk-editable (no reliable public JSON feed from local TV). Public GETs
 * read a thin slice from the schools snapshot — never scrape TV on request.
 * Entries whose Detroit date is not today are never shown as live closings.
 */

import { detroitDayKey } from "@/lib/dates";
import { getSiteId } from "@/lib/sites";
import {
  ANN_ARBOR_SCHOOL_DISTRICT_ORDER,
} from "@/lib/sites/ann-arbor/schools";

export const SCHOOL_CLOSING_STATUSES = [
  "closed",
  "delay",
  "early_dismissal",
  "virtual",
] as const;

export type SchoolClosingStatus = (typeof SCHOOL_CLOSING_STATUSES)[number];

export type SchoolClosingEntry = {
  district: string;
  status: SchoolClosingStatus;
  /** Optional note, e.g. "2-hour delay" — never invent. */
  note?: string | null;
};

/**
 * Desk + AppData row. `date` is America/Detroit YYYY-MM-DD.
 * Public pages hide the whole list when date ≠ today.
 */
export type SchoolClosingsState = {
  v: 1;
  date: string;
  checked_at: string;
  /** Quiet credit — Desk, or a named tip source. */
  source: string;
  entries: SchoolClosingEntry[];
};

/** Thin public view (same shape; page applies today filter again). */
export type PublicSchoolClosings = SchoolClosingsState;

/**
 * Greater-bay districts for closings chips (calendars may still be empty).
 * Includes map-ring schools parents ask about on snow mornings.
 */
export const TRAVERSE_CLOSING_DISTRICTS = [
  "TCAPS",
  "GTACS",
  "TC Christian",
  "Grand Traverse Academy",
  "Kingsley",
  "Buckley",
  "Elk Rapids",
  "Suttons Bay",
  "Leland",
  "Glen Lake",
  "Benzie Central",
  "Frankfort",
  "Kalkaska",
] as const;

export function getClosingDistricts(): readonly string[] {
  return getSiteId() === "ann-arbor"
    ? ANN_ARBOR_SCHOOL_DISTRICT_ORDER
    : TRAVERSE_CLOSING_DISTRICTS;
}

export function isSchoolClosingStatus(
  value: unknown,
): value is SchoolClosingStatus {
  return (
    typeof value === "string" &&
    (SCHOOL_CLOSING_STATUSES as readonly string[]).includes(value)
  );
}

export function schoolClosingStatusLabel(status: SchoolClosingStatus): string {
  switch (status) {
    case "closed":
      return "Closed";
    case "delay":
      return "Delayed";
    case "early_dismissal":
      return "Early dismissal";
    case "virtual":
      return "Virtual day";
  }
}

/** True when this status should appear on the live closings list. */
export function isActiveClosingStatus(status: SchoolClosingStatus): boolean {
  return true;
}

export function emptySchoolClosings(
  at = new Date(),
  source = "Desk",
): SchoolClosingsState {
  return {
    v: 1,
    date: detroitDayKey(at),
    checked_at: at.toISOString(),
    source,
    entries: [],
  };
}

/**
 * Normalize Desk / import payload. Drops unknown districts and open rows.
 * Always stamps `date` + `checked_at` to the provided `at` (today on save).
 */
export function normalizeSchoolClosingsInput(
  input: unknown,
  at = new Date(),
): SchoolClosingsState {
  const allowed = new Set(getClosingDistricts());
  const raw =
    input && typeof input === "object"
      ? (input as Record<string, unknown>)
      : {};
  const source =
    typeof raw.source === "string" && raw.source.trim()
      ? raw.source.trim().slice(0, 80)
      : "Desk";

  const entriesIn = Array.isArray(raw.entries) ? raw.entries : [];
  const byDistrict = new Map<string, SchoolClosingEntry>();

  for (const row of entriesIn) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const district =
      typeof r.district === "string" ? r.district.trim() : "";
    if (!district || !allowed.has(district)) continue;
    if (!isSchoolClosingStatus(r.status)) continue;
    const noteRaw = typeof r.note === "string" ? r.note.trim() : "";
    byDistrict.set(district, {
      district,
      status: r.status,
      note: noteRaw ? noteRaw.slice(0, 120) : null,
    });
  }

  // Stable order from the district list.
  const entries: SchoolClosingEntry[] = [];
  for (const district of getClosingDistricts()) {
    const hit = byDistrict.get(district);
    if (hit) entries.push(hit);
  }

  return {
    v: 1,
    date: detroitDayKey(at),
    checked_at: at.toISOString(),
    source,
    entries,
  };
}

/**
 * Public display: only today’s Detroit-date rows. Stale lists return
 * `{ today: false, closings: null }` so the page can still show last-checked.
 */
export function schoolClosingsForDisplay(
  state: SchoolClosingsState | null | undefined,
  now = new Date(),
): {
  today: boolean;
  closings: PublicSchoolClosings | null;
  lastCheckedAt: string | null;
} {
  if (!state || state.v !== 1) {
    return { today: false, closings: null, lastCheckedAt: null };
  }
  const lastCheckedAt =
    typeof state.checked_at === "string" && state.checked_at
      ? state.checked_at
      : null;
  const todayKey = detroitDayKey(now);
  if (state.date !== todayKey) {
    return { today: false, closings: null, lastCheckedAt };
  }
  const entries = (state.entries ?? []).filter((e) =>
    isActiveClosingStatus(e.status),
  );
  return {
    today: true,
    closings: {
      v: 1,
      date: state.date,
      checked_at: state.checked_at,
      source: state.source || "Desk",
      entries,
    },
    lastCheckedAt,
  };
}

export type SchoolBreakHighlight = {
  title: string;
  starts_at: string;
  /** Last Detroit day of a collapsed consecutive range; omitted for a single day. */
  ends_at?: string;
  district: string;
};

const BREAK_HIGHLIGHT_MARKERS = [
  "spring break",
  "spring recess",
  "winter break",
  "winter recess",
  "holiday break",
  "christmas break",
  "thanksgiving break",
  "mid-winter",
  "midwinter",
  "first day",
  "last day",
  "return to school",
  "classes resume",
  "class resume",
  "school resumes",
  "schools resume",
  "students return",
  "back to school",
];

function isBreakHighlightTitle(title: string): boolean {
  const t = title.toLowerCase();
  if (BREAK_HIGHLIGHT_MARKERS.some((m) => t.includes(m))) return true;
  if (
    /\b(classes|school|schools|students)\s+resume/.test(t) ||
    /\bresume\s+(classes|school)\b/.test(t)
  ) {
    return true;
  }
  return false;
}

/** Family key so consecutive spring-recess rows collapse together. */
export function schoolBreakFamily(title: string): string {
  const t = title.toLowerCase();
  if (/spring\s*(break|recess)|easter break/.test(t)) return "spring";
  if (/winter\s*(break|recess)|christmas break|holiday break|mid-?winter/.test(t)) {
    return "winter";
  }
  if (/thanksgiving/.test(t)) return "thanksgiving";
  if (
    /return to school|classes resume|class resume|school resumes|schools resume|students return|back to school|first day/.test(
      t,
    ) ||
    /\b(classes|school|schools|students)\s+resume/.test(t)
  ) {
    return "return";
  }
  if (/last day/.test(t)) return "last";
  return t.replace(/\s+/g, " ").trim();
}

function detroitDayDiff(fromIso: string, toIso: string): number {
  const from = detroitDayKey(fromIso);
  const to = detroitDayKey(toIso);
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / 86_400_000);
}

function weekdayDetroit(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Detroit",
    weekday: "short",
  }).format(new Date(iso));
}

/** Consecutive calendar days, or a Friday–Monday weekend gap in the same break. */
function isCollapsibleBreakGap(prevIso: string, nextIso: string): boolean {
  const diff = detroitDayDiff(prevIso, nextIso);
  if (diff === 1) return true;
  if (diff === 2 || diff === 3) {
    return weekdayDetroit(prevIso) === "Fri" && weekdayDetroit(nextIso) === "Mon";
  }
  return false;
}

/**
 * Collapse consecutive same-district break days into one range.
 * Never invents dates — only joins rows already on the calendar.
 */
export function collapseSchoolBreakHighlights(
  items: Array<{ title: string; starts_at: string; district: string }>,
): SchoolBreakHighlight[] {
  const byDistrict = new Map<
    string,
    Array<{ title: string; starts_at: string; district: string }>
  >();
  for (const item of items) {
    const list = byDistrict.get(item.district) ?? [];
    list.push(item);
    byDistrict.set(item.district, list);
  }

  const out: SchoolBreakHighlight[] = [];
  for (const rows of byDistrict.values()) {
    const sorted = [...rows].sort(
      (a, b) =>
        new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime(),
    );
    const districtOut: SchoolBreakHighlight[] = [];
    for (const item of sorted) {
      const prev = districtOut[districtOut.length - 1];
      const prevEnd = prev?.ends_at ?? prev?.starts_at;
      if (
        prev &&
        schoolBreakFamily(prev.title) === schoolBreakFamily(item.title) &&
        prevEnd &&
        isCollapsibleBreakGap(prevEnd, item.starts_at)
      ) {
        prev.ends_at = item.starts_at;
        continue;
      }
      districtOut.push({
        title: item.title,
        starts_at: item.starts_at,
        district: item.district,
      });
    }
    out.push(...districtOut);
  }

  return out.sort((a, b) => {
    const byDate =
      new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime();
    if (byDate !== 0) return byDate;
    return a.district.localeCompare(b.district);
  });
}

/** Upcoming break-like important dates (title match only — never invent). */
export function selectSchoolBreakHighlights(
  items: Array<{ title: string; starts_at: string; district: string }>,
  limit = 8,
): SchoolBreakHighlight[] {
  const matched = items.filter((item) => isBreakHighlightTitle(item.title));
  const collapsed = collapseSchoolBreakHighlights(matched);
  return collapsed.slice(0, limit);
}

/** Official parent-facing lists when today’s closings have not been checked. */
export const TRAVERSE_CLOSING_OFFICIAL_LINKS = [
  {
    name: "TCAPS",
    href: "https://www.tcaps.net/",
  },
  {
    name: "9&10 News school closings",
    href: "https://www.9and10news.com/weather/school-closings/",
  },
  {
    name: "UpNorthLive closings",
    href: "https://upnorthlive.com/weather/closings",
  },
] as const;

export const ANN_ARBOR_CLOSING_OFFICIAL_LINKS = [
  {
    name: "AAPS calendars",
    href: "https://www.a2schools.org/about-aaps/calendars",
  },
] as const;

export function getSchoolClosingOfficialLinks(): ReadonlyArray<{
  name: string;
  href: string;
}> {
  return getSiteId() === "ann-arbor"
    ? ANN_ARBOR_CLOSING_OFFICIAL_LINKS
    : TRAVERSE_CLOSING_OFFICIAL_LINKS;
}
