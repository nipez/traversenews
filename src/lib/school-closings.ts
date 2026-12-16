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

/** Upcoming break-like Important dates (title match only — never invent). */
export function selectSchoolBreakHighlights(
  items: Array<{ title: string; starts_at: string; district: string }>,
  limit = 8,
): Array<{ title: string; starts_at: string; district: string }> {
  const markers = [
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
  ];
  const out: Array<{ title: string; starts_at: string; district: string }> = [];
  for (const item of items) {
    const t = item.title.toLowerCase();
    if (!markers.some((m) => t.includes(m))) continue;
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}
