/**
 * /sources directory: profiles, exclusions, schema shapes.
 * Run: npm run test:sources-directory
 */
import assert from "node:assert/strict";
import { createTraverseSeedData } from "../src/lib/data/seed";
import {
  sourcesDirectoryJsonLd,
  sourcesItemListJsonLd,
} from "../src/lib/json-ld";
import {
  publicMetaDescriptions,
  publicPageMeta,
  publicTitleSegments,
} from "../src/lib/page-meta";
import { buildSitemapXml } from "../src/lib/sitemap";
import { resetSiteCache } from "../src/lib/sites";
import { resetSeedCatalog } from "../src/lib/data/store";
import {
  directoryExcludesDisabledAndAggregators,
  getActiveNewsOutletProfiles,
  getSourcesLinkGroups,
  localNewsProfiles,
  NEWS_OUTLET_PROFILES,
  outletFrequencyBadge,
  outletPaywallBadge,
  PAYWALL_LAST_CHECKED,
  SOURCES_PUBLIC_JARGON,
  statewideNewsProfiles,
} from "../src/lib/sources-directory";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

function setSite(id: string) {
  process.env.SITE_ID = id;
  process.env.NEXT_PUBLIC_SITE_ID = id;
  process.env.NEXT_PUBLIC_SITE_URL = "";
  resetSiteCache();
  resetSeedCatalog();
}

setSite("traverse");

{
  const seed = createTraverseSeedData();
  const byId = new Map(seed.sources.map((s) => [s.id, s]));

  // All 12 active General news outlets must be profiled.
  const general = seed.sources.filter(
    (s) => s.beat_id === "beat_general" && s.enabled,
  );
  assert.equal(general.length, 12, "expected 12 active General news sources");
  for (const g of general) {
    const profile = NEWS_OUTLET_PROFILES.find((p) => p.sourceId === g.id);
    assert.ok(profile, `missing profile for ${g.id} (${g.name})`);
    assert.equal(
      profile!.homepage,
      g.homepage,
      `homepage mismatch for ${g.id}`,
    );
  }

  // Northern Express is arts/weekly but profiled.
  const northern = byId.get("src_northern");
  assert.ok(northern?.enabled, "Northern Express enabled in seed");
  assert.ok(
    NEWS_OUTLET_PROFILES.some((p) => p.sourceId === "src_northern"),
    "Northern Express profiled",
  );

  // Cadillac News / Manistee are curated regional profiles (not live seed).
  assert.ok(
    !seed.sources.some((s) => /cadillac/i.test(s.name)),
    "Cadillac News must not be in Traverse seed",
  );
  assert.ok(
    !seed.sources.some((s) => /manistee/i.test(s.name)),
    "Manistee News Advocate must not be in Traverse seed",
  );
  assert.ok(
    NEWS_OUTLET_PROFILES.some((p) => /cadillac news/i.test(p.name)),
    "Cadillac News profiled",
  );
  assert.ok(
    NEWS_OUTLET_PROFILES.some((p) => /manistee news advocate/i.test(p.name)),
    "Manistee News Advocate profiled",
  );

  // TC Business News is Off in Desk pulls but still profiled (directory-only).
  const tcbn = byId.get("src_tcbn");
  assert.equal(tcbn?.enabled, false, "TCBN disabled");
  const tcbnProfile = NEWS_OUTLET_PROFILES.find((p) => p.sourceId === "src_tcbn");
  assert.ok(tcbnProfile?.includeWhenDisabled, "TCBN includeWhenDisabled");
  assert.equal(tcbnProfile?.homepage, tcbn?.homepage, "TCBN homepage matches seed");

  const active = getActiveNewsOutletProfiles(seed.sources);
  assert.ok(
    active.some((p) => p.sourceId === "src_tcbn"),
    "TCBN in active profiles",
  );
  assert.ok(
    active.some((p) => /cadillac news/i.test(p.name)),
    "Cadillac News in active profiles",
  );
  assert.ok(
    active.some((p) => /manistee news advocate/i.test(p.name)),
    "Manistee in active profiles",
  );

  // 13 local seed-backed/profiled + Cadillac + Manistee + TCBN = 16 local,
  // plus Michigan Advance statewide → 17 primary profiles.
  assert.equal(active.length, 17, "17 primary profiled outlets");
  assert.equal(localNewsProfiles(active).length, 16, "16 local profiles");
  assert.equal(statewideNewsProfiles(active).length, 1, "1 statewide");

  const check = directoryExcludesDisabledAndAggregators(seed.sources);
  assert.equal(check.ok, true, check.reasons.join("; "));

  // Michigan Advance statewide section.
  const state = statewideNewsProfiles(active);
  assert.ok(
    state.some((p) => p.homepage.includes("michiganadvance.com")),
    "Michigan Advance in statewide",
  );
  assert.ok(
    localNewsProfiles(active).every((p) => p.section === "local"),
    "local profiles only",
  );

  // Paywall last-checked stamp.
  assert.equal(PAYWALL_LAST_CHECKED, "Dec 2026");
  assert.equal(
    active.find((p) => p.sourceId === "src_re")?.paywall,
    "metered",
    "Record-Eagle metered",
  );
  assert.equal(
    active.find((p) => p.sourceId === "src_leelanau_ent")?.paywall,
    "subscription",
    "Leelanau Enterprise subscription",
  );
  assert.equal(
    active.find((p) => p.sourceId === "src_ticker")?.paywall,
    "free",
    "Ticker free",
  );
  assert.equal(
    active.find((p) => /cadillac news/i.test(p.name))?.paywall,
    "metered",
    "Cadillac News metered",
  );
  assert.equal(
    active.find((p) => /manistee/i.test(p.name))?.paywall,
    "metered",
    "Manistee metered",
  );
  assert.equal(
    active.find((p) => p.sourceId === "src_tcbn")?.paywall,
    "subscription",
    "TCBN subscription",
  );

  // Compact groups from enabled seed beats.
  const groups = getSourcesLinkGroups(seed.sources);
  const titles = groups.map((g) => g.title);
  assert.ok(titles.includes("Civic & Government"), "civic group");
  assert.ok(titles.includes("Public Safety & Alerts"), "safety group");
  assert.ok(titles.includes("Schools"), "schools group");
  assert.ok(titles.includes("Events, Arts & Shows"), "events group");
  for (const g of groups) {
    assert.ok(g.links.length > 0, `${g.id} has links`);
    assert.ok(
      !g.links.some((l) => /dailywise/i.test(l.href)),
      `${g.id} no dailywise`,
    );
    assert.ok(
      !g.links.some((l) => /business news/i.test(l.name)),
      `${g.id} no TCBN`,
    );
    const names = g.links.map((l) => l.name.toLowerCase());
    assert.equal(
      names.length,
      new Set(names).size,
      `${g.id} must not duplicate outlet names`,
    );
  }

  // Schema: ItemList + NewsMediaOrganization.
  const schema = sourcesDirectoryJsonLd(
    active.map((p) => ({ name: p.name, url: p.homepage })),
  );
  assert.equal(schema["@context"], "https://schema.org");
  assert.ok(Array.isArray(schema["@graph"]), "schema graph");
  const list = schema["@graph"][0] as Record<string, unknown>;
  assert.equal(list["@type"], "ItemList");
  assert.ok(
    (list.numberOfItems as number) === active.length,
    "ItemList count",
  );
  const orgs = schema["@graph"].slice(1) as Array<Record<string, unknown>>;
  assert.ok(
    orgs.every((o) => o["@type"] === "NewsMediaOrganization"),
    "NewsMediaOrganization nodes",
  );
  assert.ok(
    orgs.every((o) => typeof o.url === "string" && !("logo" in o)),
    "no outlet logos in schema",
  );
  assert.ok(
    orgs.some((o) => o.name === "Cadillac News"),
    "Cadillac News in schema",
  );
  assert.ok(
    orgs.some((o) => o.name === "Manistee News Advocate"),
    "Manistee in schema",
  );
  assert.ok(
    orgs.some((o) => o.name === "Traverse City Business News"),
    "TCBN in schema",
  );

  const listOnly = sourcesItemListJsonLd([
    { name: "The Ticker", url: "https://www.traverseticker.com" },
  ]);
  assert.equal(listOnly["@type"], "ItemList");

  // SEO title + canonical.
  const title = publicTitleSegments().sources;
  assert.equal(
    title,
    "Traverse City News Sources: Newspapers, TV, Radio & Local Sites",
  );
  assert.ok(
    !publicMetaDescriptions().sources
      .toLowerCase()
      .includes("news in traverse city mi"),
    "meta must not target homepage phrase",
  );
  const meta = publicPageMeta(title, {
    description: publicMetaDescriptions().sources,
    canonicalPath: "/sources",
    absoluteTitle: true,
  });
  assert.equal(
    (meta.title as { absolute?: string })?.absolute,
    title,
    "absolute document title",
  );
  assert.equal(
    (meta.alternates as { canonical?: string })?.canonical,
    "/sources",
  );

  // Sitemap includes /sources.
  const xml = buildSitemapXml({});
  assert.ok(
    xml.includes("https://traverse.news/sources"),
    "sitemap has /sources",
  );
  assert.ok(
    xml.includes("https://traverse.news/schools"),
    "sitemap has /schools",
  );

  // Public copy: reader-facing only — no Desk jargon.
  const publicCopy = [
    ...NEWS_OUTLET_PROFILES.map((p) => p.howWeUse),
    ...active.map((p) => p.howWeUse),
  ].join("\n");
  for (const jargon of SOURCES_PUBLIC_JARGON) {
    assert.equal(
      publicCopy.includes(jargon),
      false,
      `public outlet copy must not include “${jargon}”`,
    );
  }
  for (const p of active) {
    assert.ok(p.howWeUse.trim().length > 20, `${p.name} needs a reader sentence`);
    assert.doesNotMatch(p.howWeUse, /\bDesk\b/);
    assert.doesNotMatch(p.howWeUse, /homepage bay/i);
    assert.doesNotMatch(p.howWeUse, /paywalled body/i);
    assert.doesNotMatch(p.howWeUse, /morning letter/i);
  }

  assert.equal(outletPaywallBadge("free"), "Free");
  assert.equal(outletPaywallBadge("metered"), "Paywalled");
  assert.equal(outletPaywallBadge("subscription"), "Paywalled");
  assert.equal(outletFrequencyBadge("Daily (print + web)"), "Daily");
  assert.equal(outletFrequencyBadge("Weekly (print + web)"), "Weekly");
  assert.equal(outletFrequencyBadge("Monthly (print + web)"), "Monthly");

  const here = dirname(fileURLToPath(import.meta.url));
  const sourcesPage = readFileSync(
    join(here, "../src/app/sources/page.tsx"),
    "utf8",
  );
  assert.equal(
    sourcesPage.includes("Active desks from our catalog"),
    false,
    "sources page must not say Active desks from our catalog",
  );
  assert.match(sourcesPage, /Local and regional newsrooms we read/);
  assert.match(sourcesPage, /Local News/);
  assert.match(sourcesPage, /Public Safety/);
  assert.equal(
    (sourcesPage.match(/variant="sources-banner"/g) ?? []).length,
    1,
    "sources page keeps one compact signup banner",
  );
  assert.match(sourcesPage, /sources-signup-end/);
  for (const jargon of SOURCES_PUBLIC_JARGON) {
    assert.equal(
      sourcesPage.includes(jargon),
      false,
      `sources page must not include “${jargon}”`,
    );
  }
}

console.log("test-sources-directory: ok");
