import { readFileSync } from "node:fs";
import { join } from "node:path";
import { notFound } from "next/navigation";
import { AlertsStrip } from "@/components/AlertsStrip";
import { AroundTheBay } from "@/components/AroundTheBay";
import { CivicList } from "@/components/CivicList";
import { LeadStory } from "@/components/LeadStory";
import { MorningScanSignup } from "@/components/MorningScanSignup";
import { PublicShell } from "@/components/PublicShell";
import { SchoolsRailCard } from "@/components/SchoolsRailCard";
import { TonightBlock } from "@/components/TonightBlock";
import type { PublicHomeSnapshot } from "@/lib/public-snapshots";
import { resolveHomeHero } from "@/lib/section-headers";
import { getPageCopySnapshot, getSectionHeadersSnapshot } from "@/lib/public-snapshots";

export const dynamic = "force-dynamic";

/**
 * Local redesign preview only. Loads today's cleaned public:home fixture so
 * screenshots use real Traverse City copy without a live KV pull.
 * Disabled in production builds.
 */
export default async function HomePreviewPage() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_HOME_PREVIEW !== "1") {
    notFound();
  }

  const raw = readFileSync(
    join(process.cwd(), "scripts/fixtures/home-preview-redesign.json"),
    "utf8",
  );
  const snap = JSON.parse(raw) as PublicHomeSnapshot;
  const [headers, pageCopy] = await Promise.all([
    getSectionHeadersSnapshot(),
    getPageCopySnapshot(),
  ]);
  const hero = resolveHomeHero(headers.headers.home);

  return (
    <PublicShell
      active="/"
      header="hero"
      weatherLine={"37° / 28° · fog"}
      heroSrc={hero.src}
      heroAlt={hero.alt}
      heroDek={pageCopy.copy.hero_dek}
    >
      <div className="home-grid">
        <div className="home-main">
          {snap.lead ? <LeadStory lead={snap.lead} /> : null}
          <AroundTheBay items={snap.around} />
        </div>
        <aside className="home-rail">
          <div className="home-rail-signup">
            <MorningScanSignup variant="teal" pitch="home" />
          </div>
          <AlertsStrip items={snap.alerts} />
          <SchoolsRailCard />
          <TonightBlock events={snap.weekendEvents} limit={4} />
          <CivicList
            events={snap.civic}
            showStamp
            linkLabel="Full calendar"
            limit={5}
          />
        </aside>
      </div>
    </PublicShell>
  );
}
