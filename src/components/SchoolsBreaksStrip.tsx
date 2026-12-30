import { formatCivicDate, formatShortDate } from "@/lib/dates";
import {
  selectSchoolBreakHighlights,
  type SchoolBreakHighlight,
} from "@/lib/school-closings";
import type { SchoolCalendarItem } from "@/lib/types";

type DistrictBlock = {
  district: string;
  months: Array<{ items: SchoolCalendarItem[] }>;
};

function formatBreakWhen(item: SchoolBreakHighlight): string {
  const start = formatCivicDate(item.starts_at);
  if (!item.ends_at) return `${start.monthAbbr} ${start.label}`;
  const end = formatCivicDate(item.ends_at);
  if (start.monthAbbr === end.monthAbbr) {
    return `${start.monthAbbr} ${start.label}–${end.label}`;
  }
  return `${start.monthAbbr} ${start.label}–${end.monthAbbr} ${end.label}`;
}

function formatBreakWhenLong(item: SchoolBreakHighlight): string {
  if (!item.ends_at) return formatShortDate(item.starts_at);
  return `${formatShortDate(item.starts_at)} – ${formatShortDate(item.ends_at)}`;
}

/**
 * Short “breaks & key dates” strip from already-imported important dates.
 * Never invents spring break — only titles already on the calendar.
 */
export function SchoolsBreaksStrip({
  districts,
}: {
  districts: DistrictBlock[];
}) {
  const flat: SchoolCalendarItem[] = [];
  for (const block of districts) {
    for (const month of block.months) {
      for (const item of month.items) flat.push(item);
    }
  }
  const highlights = selectSchoolBreakHighlights(flat, 10);
  if (highlights.length === 0) return null;

  return (
    <section className="schools-breaks" aria-label="Breaks and key dates">
      <header className="schools-breaks-head">
        <p className="schools-closings-kicker">Calendar</p>
        <h2 className="schools-breaks-hed">Breaks &amp; key dates</h2>
        <p className="schools-breaks-dek">
          Spring break, winter break, first and last day, and return-to-school
          dates — from official district calendars below.
        </p>
      </header>
      <ul className="schools-breaks-list">
        {highlights.map((item) => {
          return (
            <li
              key={`${item.district}:${item.starts_at}:${item.ends_at ?? ""}:${item.title}`}
              className="schools-breaks-row"
            >
              <span className="schools-breaks-when">{formatBreakWhen(item)}</span>
              <span className="schools-breaks-title">{item.title}</span>
              <span className="schools-breaks-district">{item.district}</span>
              <span className="sr-only">{formatBreakWhenLong(item)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
