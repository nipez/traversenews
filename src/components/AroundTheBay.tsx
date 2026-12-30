import { formatBayDay } from "@/lib/dates";
import { isRecordEagleCluster } from "@/lib/paywall";
import { getSite } from "@/lib/sites";
import type { ClusteredStory } from "@/lib/types";

type BayItem = Pick<
  ClusteredStory,
  "id" | "title" | "dek" | "url" | "published_at" | "sources"
>;

/** Around the bay — title first, RSS dek when present, source pills. */
export function AroundTheBay({ items }: { items: BayItem[] }) {
  const shown = items.slice(0, 18);

  return (
    <section className="bay-section">
      <div className="bay-head">
        <h2 className="bay-hed">{getSite().aroundLabel}</h2>
      </div>
      {shown.length === 0 ? (
        <p className="bay-empty">
          No headlines yet.
        </p>
      ) : (
        <ul className="bay-grid">
          {shown.map((item) => {
            const dek = item.dek?.trim() ?? "";
            const paywalled = isRecordEagleCluster(
              item as ClusteredStory,
            );
            const dayLabel = formatBayDay(item.published_at);
            return (
              <li key={item.id} className="bay-item">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bay-item-link"
                >
                  <h3 className="bay-title">{item.title}</h3>
                  {dek ? <p className="bay-dek">{dek}</p> : null}
                  <div className="bay-meta">
                    {item.sources.slice(0, 2).map((s) => (
                      <span key={s.id} className="source-box">
                        {s.name}
                      </span>
                    ))}
                    {paywalled ? (
                      <span className="paywall-pill">Paywall</span>
                    ) : null}
                    {dayLabel ? (
                      <span className="bay-rel">{dayLabel}</span>
                    ) : null}
                  </div>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
