import Link from "next/link";
import { DeskRail } from "@/components/DeskRail";
import { MobileInlineSignup } from "@/components/MobileInlineSignup";
import { PublicShell } from "@/components/PublicShell";
import { SectionHero } from "@/components/SectionHero";
import { SportsThisWeek } from "@/components/SportsThisWeek";
import { formatShortDate } from "@/lib/dates";
import { sportsHeadlineDateLabel } from "@/lib/sports";
import { isRecordEagleStory } from "@/lib/paywall";
import {
  getSectionHeadersSnapshot,
  getSportsSnapshot,
  type PublicSportsStoryCard,
} from "@/lib/public-snapshots";
import {
  publicMetaDescriptions,
  publicPageMeta,
  publicTitleSegments,
} from "@/lib/page-meta";
import { getSite } from "@/lib/sites";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return publicPageMeta(publicTitleSegments().sports, {
    description: publicMetaDescriptions().sports,
    canonicalPath: "/sports",
  });
}

function SportsList({ items }: { items: PublicSportsStoryCard[] }) {
  if (items.length === 0) {
    return (
      <p className="sports-empty">
        No sports headlines yet.
      </p>
    );
  }

  return (
    <ul className="sports-list">
      {items.map((item) => (
        <li key={item.id} className="sports-item">
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="sports-item-link"
          >
            <h3 className="sports-title">{item.title}</h3>
            <div className="sports-meta">
              <span className="source-box">{item.source_name}</span>
              {isRecordEagleStory(item) ? (
                <span className="paywall-pill">Paywall</span>
              ) : null}
              <span className="sports-day">
                {sportsHeadlineDateLabel(
                  item.title,
                  item.published_at,
                  formatShortDate,
                )}
              </span>
            </div>
          </a>
        </li>
      ))}
    </ul>
  );
}

export default async function SportsPage() {
  const snap = await getSportsSnapshot();
  const headers = await getSectionHeadersSnapshot();
  const weekGames = snap.weekGames;
  const nextWeekGames = snap.nextWeekGames ?? [];
  const unique = snap.stories;
  const varsity = unique.filter((s) => s.beat_id === "beat_sports");
  const prepOnly = unique.filter((s) => s.beat_id === "beat_hs_sports");
  const showHsSubhead = varsity.length > 0 && prepOnly.length > 0;

  return (
    <PublicShell active="/sports" header="compact">
      <SectionHero
        kicker="Scores & prep"
        title="Sports"
        header={headers.headers.sports}
        dek={getSite().pageCopy.sportsDek}
      />
      <div className="about-layout sports-layout">
        <div className="about-essay sports-main">
          <SportsThisWeek thisWeek={weekGames} nextWeek={nextWeekGames} />

          {showHsSubhead ? (
            <>
              <section className="sports-section">
                <h2 className="sports-subhed">Sports</h2>
                <SportsList items={varsity} />
              </section>
              <section className="sports-section">
                <h2 className="sports-subhed">High school</h2>
                <SportsList items={prepOnly} />
              </section>
            </>
          ) : (
            <SportsList items={unique} />
          )}

          <p className="sports-foot">
            Also on <Link href="/">Today</Link> in {getSite().aroundLabel}.
          </p>
          <MobileInlineSignup pitch="sports" />
        </div>

        <DeskRail
          active="/sports"
          sportsBeats={getSite().sportsBeatLinks}
          signupPitch="sports"
        />
      </div>
    </PublicShell>
  );
}
