import { AlertsStrip } from "@/components/AlertsStrip";
import { AroundTheBay } from "@/components/AroundTheBay";
import { CivicList } from "@/components/CivicList";
import { LeadStory } from "@/components/LeadStory";
import { MobileInlineSignup } from "@/components/MobileInlineSignup";
import { MoreFromUs } from "@/components/MoreFromUs";
import { MorningScanSignup } from "@/components/MorningScanSignup";
import { PublicShell } from "@/components/PublicShell";
import { SchoolsRailCard } from "@/components/SchoolsRailCard";
import { TonightBlock } from "@/components/TonightBlock";
import { getOriginalsSnapshot } from "@/lib/public-snapshots";
import { getHomepageData } from "@/lib/queries";
import type { Story } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const {
    lead,
    around,
    weekendEvents,
    civic,
    alerts,
    weatherLine,
    heroSrc,
    heroAlt,
    heroDek,
  } = await getHomepageData();

  const originals = await getOriginalsSnapshot();
  const moreStories: Story[] = Object.values(originals.bySlug)
    .filter((card) => card.slug !== lead?.slug)
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .slice(0, 3)
    .map((card) => ({
      id: card.id,
      source_id: "src_tn",
      title: card.title,
      dek: card.dek,
      url: card.url,
      published_at: card.published_at,
      is_original: true,
      body: null,
      image_url: card.image_url,
      byline: card.byline,
      slug: card.slug,
    }));

  return (
    <PublicShell
      active="/"
      header="hero"
      weatherLine={weatherLine}
      heroSrc={heroSrc}
      heroAlt={heroAlt}
      heroDek={heroDek}
    >
      <div className="home-grid">
        <div className="home-main">
          {lead ? <LeadStory lead={lead} /> : null}
          <AroundTheBay items={around} />
          <MoreFromUs stories={moreStories} />
          <MobileInlineSignup pitch="home" />
        </div>
        <aside className="home-rail">
          <div className="home-rail-signup">
            <MorningScanSignup variant="teal" pitch="home" />
          </div>
          <AlertsStrip items={alerts} />
          <SchoolsRailCard />
          <TonightBlock events={weekendEvents} limit={4} />
          <CivicList
            events={civic}
            showStamp
            linkLabel="Full calendar"
            limit={5}
          />
        </aside>
      </div>
    </PublicShell>
  );
}
