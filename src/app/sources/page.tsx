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
  outletFrequencyBadge,
  outletPaywallBadge,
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

const JUMP_LINKS = [
  { href: "#sources-local", label: "Local News" },
  { href: "#sources-statewide", label: "Statewide" },
  { href: "#sources-civic", label: "Civic" },
  { href: "#sources-safety", label: "Public Safety" },
  { href: "#sources-schools", label: "Schools" },
  { href: "#sources-events", label: "Events" },
] as const;

function OutletProfile({ outlet }: { outlet: NewsOutletProfile }) {
  const paywall = outletPaywallBadge(outlet.paywall);
  const frequency = outletFrequencyBadge(outlet.frequency);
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
      <p className="sources-profile-coverage">{outlet.coverage}</p>
      <ul className="sources-pills">
        <li className="sources-pill">{outlet.type}</li>
        <li
          className={`sources-pill ${
            paywall === "Free" ? "sources-pill-free" : "sources-pill-paywalled"
          }`}
        >
          {paywall}
        </li>
        <li className="sources-pill">{frequency}</li>
      </ul>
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
          <nav className="sources-jump" aria-label="Jump to directory sections">
            {JUMP_LINKS.map((link) => (
              <a key={link.href} href={link.href} className="sources-jump-link">
                {link.label}
              </a>
            ))}
          </nav>

          <section
            id="sources-local"
            className="sources-section"
            aria-labelledby="sources-local-hed"
          >
            <h2 id="sources-local-hed" className="sources-section-hed">
              Local &amp; regional news outlets
            </h2>
            <p className="sources-section-dek">
              Local and regional newsrooms we read. A directory for readers —
              no rankings. Paywall notes last checked {PAYWALL_LAST_CHECKED}.
            </p>
            <div className="sources-profiles">
              {local.map((outlet) => (
                <OutletProfile key={outlet.sourceId ?? outlet.name} outlet={outlet} />
              ))}
            </div>
          </section>

          {statewide.length > 0 ? (
            <section
              id="sources-statewide"
              className="sources-section"
              aria-labelledby="sources-state-hed"
            >
              <h2 id="sources-state-hed" className="sources-section-hed">
                Statewide Michigan news
              </h2>
              <p className="sources-section-dek">
                Statewide outlets we read when a Michigan story matters up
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
              <section
                key={group.id}
                id={`sources-${group.id}`}
                className="sources-group"
              >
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
                        <span aria-hidden>{"\u00A0↗"}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <div className="sources-signup-end">
            <MorningScanSignup
              variant="sources-banner"
              pitch="sources"
              headline="Get all of these in one email every morning"
            />
          </div>
        </div>
        <DeskRail active="/sources" signupPitch="sources" />
      </div>
    </PublicShell>
  );
}
