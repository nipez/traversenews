import { DeskRail } from "@/components/DeskRail";
import { MobileInlineSignup } from "@/components/MobileInlineSignup";
import { PublicShell } from "@/components/PublicShell";
import { SectionHero } from "@/components/SectionHero";
import { TRAVERSE_ALERT_HANDOFFS } from "@/lib/alert-sources";
import { filterFreshAlertCards } from "@/lib/alerts";
import { formatAlertDay } from "@/lib/dates";
import {
  publicMetaDescriptions,
  publicPageMeta,
  publicTitleSegments,
} from "@/lib/page-meta";
import {
  getAlertsSnapshot,
  type PublicAlertCard,
} from "@/lib/public-snapshots";
import { getSite } from "@/lib/sites";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return publicPageMeta(publicTitleSegments().alerts, {
    description: publicMetaDescriptions().alerts,
    canonicalPath: "/alerts",
  });
}

function AlertsList({ items }: { items: PublicAlertCard[] }) {
  const fresh = filterFreshAlertCards(items, { limit: 20 });
  if (fresh.length === 0) {
    const site = getSite();
    const links =
      site.id === "traverse"
        ? TRAVERSE_ALERT_HANDOFFS
        : [
            {
              name: "Ann Arbor Police",
              href: "https://www.a2gov.org/police-department/",
            },
            {
              name: "Washtenaw County press",
              href: "https://www.washtenaw.org/press-releases-0",
            },
          ];
    return (
      <div className="alerts-page-empty-block">
        <p className="alerts-page-empty">
          No fresh alerts right now. Closures and warnings show here for three
          days after they are posted.
        </p>
        <p className="alerts-page-empty-kicker">Official local sources</p>
        <ul className="alerts-page-empty-links">
          {links.map((link) => (
            <li key={link.name}>
              {link.href.startsWith("http") ? (
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {link.name} ↗
                </a>
              ) : (
                <span>{link.name}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <ul className="alerts-page-list">
      {fresh.map((item) => (
        <li key={item.id} className="alerts-page-item">
          <div className="alerts-meta">
            <span className="alerts-pill">{item.source_name}</span>
            <span className="bay-rel">{formatAlertDay(item.published_at)}</span>
          </div>
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="alerts-page-title"
          >
            {item.title}
          </a>
          {item.dek ? <p className="alerts-page-dek">{item.dek}</p> : null}
        </li>
      ))}
    </ul>
  );
}

export default async function AlertsPage() {
  const snap = await getAlertsSnapshot();

  return (
    <PublicShell active="/alerts" header="compact">
      <SectionHero
        kicker="Public safety"
        title="Alerts"
        header={null}
        dek="Official crashes, outages, closures, and warnings. Dated from the agency post — nothing older than three days."
      />
      <div className="about-layout alerts-layout">
        <div className="about-essay alerts-main">
          <AlertsList items={snap.alerts} />
          <p className="alerts-page-foot">
            Sources: {getSite().alertSources.map((s) => s.label).join(", ")}.
            Tip a new one from{" "}
            <a href="/tips" className="alerts-page-foot-link">
              Tips
            </a>
            .
          </p>
          <MobileInlineSignup pitch="alerts" />
        </div>
        <DeskRail active="/alerts" signupPitch="alerts" />
      </div>
    </PublicShell>
  );
}
