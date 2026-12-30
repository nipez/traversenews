import { formatBayDay } from "@/lib/dates";
import { isRecordEagleCluster } from "@/lib/paywall";
import { getSite } from "@/lib/sites";
import type { ClusteredStory } from "@/lib/types";

type BayItem = Pick<
  ClusteredStory,
  "id" | "title" | "dek" | "url" | "published_at" | "sources"
>;

const FEATURED_COUNT = 3;

function BayMeta({ item }: { item: BayItem }) {
  const paywalled = isRecordEagleCluster(item as ClusteredStory);
  const dayLabel = formatBayDay(item.published_at);
  return (
    <div className="bay-meta">
      {item.sources.slice(0, 2).map((s) => (
        <span key={s.id || s.name} className="source-box">
          {s.name}
        </span>
      ))}
      {paywalled ? <span className="paywall-pill">Paywall</span> : null}
      {dayLabel ? <span className="bay-rel">{dayLabel}</span> : null}
    </div>
  );
}

/** Around the bay — featured top tier, then a compact secondary list. */
export function AroundTheBay({ items }: { items: BayItem[] }) {
  const shown = items.slice(0, 18);
  const featured = shown.slice(0, FEATURED_COUNT);
  const more = shown.slice(FEATURED_COUNT);

  return (
    <section className="bay-section">
      <div className="bay-head">
        <h2 className="bay-hed">{getSite().aroundLabel}</h2>
        <p className="bay-kicker">Local desks</p>
      </div>
      {shown.length === 0 ? (
        <p className="bay-empty">No headlines yet.</p>
      ) : (
        <>
          <ul className="bay-featured">
            {featured.map((item, i) => {
              const dek = item.dek?.trim() ?? "";
              return (
                <li
                  key={item.id}
                  className={`bay-featured-item anim-rise bay-delay-${i + 1}`}
                >
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bay-featured-link"
                  >
                    <h3 className="bay-featured-title">{item.title}</h3>
                    {dek ? <p className="bay-featured-dek">{dek}</p> : null}
                    <BayMeta item={item} />
                  </a>
                </li>
              );
            })}
          </ul>

          {more.length > 0 ? (
            <div className="bay-more">
              <p className="bay-more-hed">More around the bay</p>
              <ul className="bay-list">
                {more.map((item, i) => {
                  const dek = item.dek?.trim() ?? "";
                  return (
                    <li
                      key={item.id}
                      className={`bay-list-item anim-rise bay-delay-${Math.min(i + 4, 6)}`}
                    >
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bay-list-link"
                      >
                        <h3 className="bay-list-title">{item.title}</h3>
                        {dek ? <p className="bay-list-dek">{dek}</p> : null}
                        <BayMeta item={item} />
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
