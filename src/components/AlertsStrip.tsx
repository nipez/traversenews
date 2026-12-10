import { formatAlertDay } from "@/lib/dates";

/**
 * Homepage Alerts rail — real Facebook tip wires only.
 * Renders nothing when empty (no dummy strip, no stale fallback).
 * Accepts compact public snapshot cards (not full Story rows).
 */
export function AlertsStrip({
  items,
}: {
  items: Array<{
    id: string;
    title: string;
    dek: string;
    url: string;
    source_name: string;
    published_at: string;
  }>;
}) {
  if (items.length === 0) return null;

  return (
    <section id="alerts" className="alerts-strip" aria-label="Alerts">
      <div className="alerts-head">
        <p className="alerts-kicker">
          <a href="/alerts" className="alerts-kicker-link">
            Alerts
          </a>
        </p>
      </div>
      <ul className="alerts-list">
        {items.map((item) => (
          <li key={item.id} className="alerts-row">
            <div className="alerts-meta">
              <span className="alerts-pill">{item.source_name}</span>
              <span className="bay-rel">{formatAlertDay(item.published_at)}</span>
            </div>
            <div className="alerts-copy">
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="alerts-title"
              >
                {item.title}
              </a>
              {item.dek ? <p className="alerts-dek">{item.dek}</p> : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
