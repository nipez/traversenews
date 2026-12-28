import { AlertsStrip } from "@/components/AlertsStrip";
import { AroundTheBay } from "@/components/AroundTheBay";
import { CivicList } from "@/components/CivicList";
import { LeadStory } from "@/components/LeadStory";
import { MorningScanSignup } from "@/components/MorningScanSignup";
import { PublicShell } from "@/components/PublicShell";
import { SchoolsRailCard } from "@/components/SchoolsRailCard";
import { TonightBlock } from "@/components/TonightBlock";
import { getHomepageData } from "@/lib/queries";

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

  return (
    <PublicShell
      active="/"
      header="hero"
      weatherLine={weatherLine}
      heroSrc={heroSrc}
      heroAlt={heroAlt}
      heroDek={heroDek}
    >
      <MorningScanSignup variant="banner" pitch="home" />
      <div className="home-grid">
        <div className="home-main">
          {lead ? <LeadStory lead={lead} /> : null}
          <AroundTheBay items={around} />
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
