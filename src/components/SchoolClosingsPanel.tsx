import { detroitDayKey } from "@/lib/dates";
import {
  getSchoolClosingOfficialLinks,
  schoolClosingStatusLabel,
  schoolClosingsForDisplay,
  type SchoolClosingsState,
} from "@/lib/school-closings";

/** Detroit clock for “last checked” — never invents a check time. */
function formatCheckedAt(iso: string | null, now = new Date()): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Detroit",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
  if (detroitDayKey(d) === detroitDayKey(now)) return time;
  const day = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Detroit",
    month: "short",
    day: "numeric",
  }).format(d);
  return `${day} at ${time}`;
}

function OfficialClosingLinks() {
  const links = getSchoolClosingOfficialLinks();
  if (links.length === 0) return null;
  return (
    <p className="schools-closings-official">
      Check your district’s alerts and these closing lists:{" "}
      {links.map((link, i) => (
        <span key={link.href}>
          {i > 0 ? (i === links.length - 1 ? " and " : ", ") : null}
          <a href={link.href} target="_blank" rel="noopener noreferrer">
            {link.name}
          </a>
        </span>
      ))}
      .
    </p>
  );
}

/**
 * Live closings / snow-day strip for /schools.
 * Never shows a prior Detroit day’s list as “today.”
 */
export function SchoolClosingsPanel({
  state,
  place = "Traverse City",
}: {
  state: SchoolClosingsState | null | undefined;
  place?: string;
}) {
  const { today, closings, lastCheckedAt } = schoolClosingsForDisplay(
    state ?? null,
  );
  const checkedLabel = formatCheckedAt(lastCheckedAt);
  const active = closings?.entries ?? [];
  const checkedToday = Boolean(today && checkedLabel);

  return (
    <section className="schools-closings" aria-label="School closings today">
      <header className="schools-closings-head">
        <p className="schools-closings-kicker">Today</p>
        <h2 className="schools-closings-hed">Closings &amp; snow days</h2>
        <p className="schools-closings-dek">
          {place} area districts. A previous day’s list is never shown as
          today’s.
        </p>
      </header>

      {!today ? (
        <>
          <p className="schools-closings-none">
            Today’s closings have not been checked yet
            {checkedLabel ? (
              <>
                {" "}
                · last checked {checkedLabel}
              </>
            ) : null}
            .
          </p>
          <OfficialClosingLinks />
        </>
      ) : active.length === 0 ? (
        <>
          <p className="schools-closings-none">
            No closings reported
            {checkedToday ? (
              <>
                {" "}
                · last checked {checkedLabel}
              </>
            ) : null}
            .
          </p>
          <OfficialClosingLinks />
        </>
      ) : (
        <>
          <ul className="schools-closings-list">
            {active.map((row) => (
              <li key={row.district} className="schools-closings-row">
                <span className="schools-closings-district">{row.district}</span>
                <span
                  className={`schools-closings-status schools-closings-status-${row.status}`}
                >
                  {schoolClosingStatusLabel(row.status)}
                </span>
                {row.note ? (
                  <span className="schools-closings-note">{row.note}</span>
                ) : null}
              </li>
            ))}
          </ul>
          {checkedLabel ? (
            <p className="schools-closings-meta">
              For {closings?.date}
              {" · "}
              last checked {checkedLabel}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
