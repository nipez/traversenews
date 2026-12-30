import Link from "next/link";
import { DeskRail } from "@/components/DeskRail";
import { JsonLd } from "@/components/JsonLd";
import { PublicShell } from "@/components/PublicShell";
import { SectionHero } from "@/components/SectionHero";
import { formatShortDate } from "@/lib/dates";
import { breadcrumbListJsonLd } from "@/lib/json-ld";
import {
  publicMetaDescriptions,
  publicPageMeta,
  publicTitleSegments,
} from "@/lib/page-meta";
import { getResultsSnapshot } from "@/lib/public-snapshots";
import { getSite } from "@/lib/sites";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return publicPageMeta(publicTitleSegments().results, {
    description: publicMetaDescriptions().results,
    canonicalPath: "/results",
  });
}

export default async function ResultsPage() {
  const snap = await getResultsSnapshot();
  const place = getSite().place;

  return (
    <PublicShell active="/results" header="compact">
      <JsonLd
        data={breadcrumbListJsonLd([
          { name: "Today", path: "/" },
          { name: "Results", path: "/results" },
        ])}
      />
      <SectionHero
        kicker="Local classics"
        title="Results"
        header={null}
        dek={`Short results stories from recurring ${place} events — race finishes and festival tallies, grouped by event.`}
      />
      <div className="about-layout results-layout">
        <div className="about-essay results-main">
          {snap.groups.length === 0 ? (
            <p className="results-empty">
              No results stories on the hub yet. Race finishes and festival
              tallies from recurring local events, such as the Iceman Cometh,
              will collect here.
            </p>
          ) : (
            <div className="results-groups">
              {snap.groups.map((group) => (
                <section
                  key={group.event_key}
                  id={group.event_key}
                  className="results-group"
                  aria-label={group.event_name}
                >
                  <header className="results-group-head">
                    <p className="results-group-kicker">Event</p>
                    <h2 className="results-group-hed">{group.event_name}</h2>
                  </header>
                  <ul className="results-list">
                    {group.stories.map((story) => (
                      <li key={story.slug} className="results-row">
                        <p className="results-when">
                          {formatShortDate(story.published_at)}
                        </p>
                        <div className="results-copy">
                          <Link
                            href={`/story/${story.slug}`}
                            className="results-title"
                          >
                            {story.title}
                          </Link>
                          {story.dek ? (
                            <p className="results-dek">{story.dek}</p>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
        <DeskRail active="/results" />
      </div>
    </PublicShell>
  );
}
