import { formatCivicDate, formatShortDate } from "@/lib/dates";
import { selectSchoolBreakHighlights } from "@/lib/school-closings";
import type { SchoolCalendarItem } from "@/lib/types";

type DistrictBlock = {
  district: string;
  months: Array<{ items: SchoolCalendarItem[] }>;
};

/**
 * Short “breaks & key dates” strip from already-imported Important dates.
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
          Spring break, winter break, first and last day — from official
          district calendars below.
        </p>
      </header>
      <ul className="schools-breaks-list">
        {highlights.map((item) => {
          const d = formatCivicDate(item.starts_at);
          return (
            <li
              key={`${item.district}:${item.starts_at}:${item.title}`}
              className="schools-breaks-row"
            >
              <span className="schools-breaks-when">
                {d.monthAbbr} {d.label}
              </span>
              <span className="schools-breaks-title">{item.title}</span>
              <span className="schools-breaks-district">{item.district}</span>
              <span className="sr-only">{formatShortDate(item.starts_at)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
