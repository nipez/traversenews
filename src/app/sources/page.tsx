import Link from "next/link";
import { DeskRail } from "@/components/DeskRail";
import { JsonLd } from "@/components/JsonLd";
import { MorningScanSignup } from "@/components/MorningScanSignup";
import { PublicShell } from "@/components/PublicShell";
import { SectionHero } from "@/components/SectionHero";
import {
  breadcrumbListJsonLd,
  sourcesDirectoryJsonLd,
} from "@/lib/json-ld";
import {
  publicMetaDescriptions,
  publicPageMeta,
  publicTitleSegments,
} from "@/lib/page-meta";
import {
  getActiveNewsOutletProfiles,
  getSourcesLinkGroups,
  localNewsProfiles,
  PAYWALL_LAST_CHECKED,
  statewideNewsProfiles,
  type NewsOutletProfile,
} from "@/lib/sources-directory";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return publicPageMeta(publicTitleSegments().sources, {
    description: publicMetaDescriptions().sources,
    canonicalPath: "/sources",
    absoluteTitle: true,
  });
}

function OutletProfile({ outlet }: { outlet: NewsOutletProfile }) {
  return (
    <article className="sources-profile">
      <h3 className="sources-profile-name">
        <a
          href={outlet.homepage}
          target="_blank"
          rel="noopener noreferrer"
        >
          {outlet.name}
          <span aria-hidden> ↗</span>
        </a>
      </h3>
      <dl className="sources-profile-meta">
        <div>
          <dt>Type</dt>
          <dd>{outlet.type}</dd>
        </div>
        <div>
          <dt>Coverage</dt>
          <dd>{outlet.coverage}</dd>
        </div>
        <div>
          <dt>Primary beat</dt>
          <dd>{outlet.primaryBeat}</dd>
        </div>
        <div>
          <dt>Publishing</dt>
          <dd>{outlet.frequency}</dd>
        </div>
        <div>
          <dt>Paywall</dt>
          <dd>
            {outlet.paywallLabel}
            <span className="sources-paywall-checked">
              {" "}
              · Last checked: {PAYWALL_LAST_CHECKED}
            </span>
          </dd>
        </div>
      </dl>
      <p className="sources-profile-use">{outlet.howWeUse}</p>
    </article>
  );
}

export default function SourcesPage() {
  const profiles = getActiveNewsOutletProfiles();
  const local = localNewsProfiles(profiles);
  const statewide = statewideNewsProfiles(profiles);
  const groups = getSourcesLinkGroups();
  const schemaOutlets = profiles.map((p) => ({
    name: p.name,
    url: p.homepage,
  }));

  return (
    <PublicShell active="/sources" header="compact">
      <JsonLd
        data={breadcrumbListJsonLd([
          { name: "Today", path: "/" },
          { name: "Sources", path: "/sources" },
        ])}
      />
      <JsonLd data={sourcesDirectoryJsonLd(schemaOutlets)} />
      <SectionHero
        kicker="Local newsrooms"
        title="News sources"
        header={null}
        dek={
          <>
            Newspapers, TV, radio, and local sites we read for Traverse City
            and the surrounding counties — with paywall notes and how each
            feeds{" "}
            <Link href="/" className="sources-inline-link">
              today&apos;s Traverse City news
            </Link>
            .
          </>
        }
      />
      <div className="about-layout sources-layout">
        <div className="about-essay sources-main">
          <MorningScanSignup
            variant="sources-banner"
            pitch="sources"
            headline="Get all of these in one email every morning"
          />

          <section
            className="sources-section"
            aria-labelledby="sources-local-hed"
          >
            <h2 id="sources-local-hed" className="sources-section-hed">
              Local &amp; regional news outlets
            </h2>
            <p className="sources-section-dek">
              Active desks from our catalog. Neutral directory — no rankings.
            </p>
            <div className="sources-profiles">
              {local.map((outlet) => (
                <OutletProfile key={outlet.sourceId ?? outlet.name} outlet={outlet} />
              ))}
            </div>
          </section>

          {statewide.length > 0 ? (
            <section
              className="sources-section"
              aria-labelledby="sources-state-hed"
            >
              <h2 id="sources-state-hed" className="sources-section-hed">
                Statewide Michigan news
              </h2>
              <p className="sources-section-dek">
                Statewide outlets we use when a Michigan story matters up
                north.
              </p>
              <div className="sources-profiles">
                {statewide.map((outlet) => (
                  <OutletProfile
                    key={outlet.sourceId ?? outlet.name}
                    outlet={outlet}
                  />
                ))}
              </div>
            </section>
          ) : null}

          <div className="sources-groups">
            {groups.map((group) => (
              <section key={group.id} className="sources-group">
                <h2 className="sources-group-hed">{group.title}</h2>
                {group.id === "schools" ? (
                  <p className="sources-group-dek">
                    Closings, snow days, and district calendars live on{" "}
                    <Link href="/schools" className="sources-inline-link">
                      Schools
                    </Link>
                    . Official calendars below.
                  </p>
                ) : null}
                <ul className="sources-group-list">
                  {group.links.map((link) => (
                    <li key={`${group.id}-${link.href}`}>
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {link.name}
                        <span aria-hidden> ↗</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <MorningScanSignup
            variant="sources-banner"
            pitch="sources"
            headline="Get all of these in one email every morning"
          />
        </div>
        <DeskRail active="/sources" signupPitch="sources" />
      </div>
    </PublicShell>
  );
}
