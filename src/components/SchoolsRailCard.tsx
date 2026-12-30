import Link from "next/link";

/**
 * Homepage rail teaser for /schools — evergreen hub link, no invented
 * closings. Matches Civic / Coming up rail weight without a live data pull.
 */
export function SchoolsRailCard() {
  return (
    <section className="schools-rail-card" aria-label="Schools">
      <div className="schools-rail-head">
        <p className="schools-rail-kicker">Parents</p>
        <h2 className="schools-rail-hed">Schools</h2>
      </div>
      <p className="schools-rail-dek">
        TCAPS and Grand Traverse-area closings, snow days, and district
        calendars.
      </p>
      <Link href="/schools" className="schools-rail-more">
        Closings &amp; calendars →
      </Link>
    </section>
  );
}
