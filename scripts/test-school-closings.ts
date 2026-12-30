/**
 * School closings + /schools SEO helpers.
 * Run: npx tsx scripts/test-school-closings.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSchoolsFaqItems } from "../src/components/SchoolsFaq";
import { faqPageJsonLd, schoolsHubJsonLd } from "../src/lib/json-ld";
import {
  publicMetaDescriptions,
  publicTitleSegments,
} from "../src/lib/page-meta";
import { buildSchoolsSnapshot } from "../src/lib/public-snapshots";
import {
  collapseSchoolBreakHighlights,
  emptySchoolClosings,
  getSchoolClosingOfficialLinks,
  normalizeSchoolClosingsInput,
  schoolClosingsForDisplay,
  selectSchoolBreakHighlights,
  TRAVERSE_CLOSING_DISTRICTS,
  TRAVERSE_CLOSING_OFFICIAL_LINKS,
} from "../src/lib/school-closings";
import { createSeedData } from "../src/lib/data/seed";
import { resetSeedCatalog } from "../src/lib/data/store";
import { resetSiteCache } from "../src/lib/sites";
import { buildSitemapXml } from "../src/lib/sitemap";

function setSite(id: string) {
  process.env.SITE_ID = id;
  process.env.NEXT_PUBLIC_SITE_ID = id;
  process.env.NEXT_PUBLIC_SITE_URL = "";
  resetSiteCache();
  resetSeedCatalog();
}

setSite("traverse");

{
  const t = publicTitleSegments();
  assert.equal(
    t.schools,
    "Traverse City Schools: Closings, TCAPS & Area Calendars",
  );
  assert.ok(t.schools.length <= 60, `schools title under 60 (got ${t.schools.length})`);
  const d = publicMetaDescriptions().schools;
  assert.match(d, /closed today/i);
  assert.match(d, /TCAPS/i);
  assert.match(d, /Grand Traverse|school board/i);
  assert.match(d, /snow|closing/i);

  const hub = schoolsHubJsonLd({
    name: t.schools,
    description: d,
  });
  assert.equal(hub["@type"], "CollectionPage");
  assert.equal(hub.url, "https://traverse.news/schools");
  assert.match(String(hub.description), /TCAPS/i);

  const xml = buildSitemapXml({});
  assert.ok(xml.includes("https://traverse.news/schools"), "sitemap /schools");
}

{
  assert.ok(TRAVERSE_CLOSING_DISTRICTS.includes("TCAPS"));
  assert.ok(TRAVERSE_CLOSING_DISTRICTS.includes("Buckley"));
  assert.ok(TRAVERSE_CLOSING_DISTRICTS.includes("Benzie Central"));
  assert.ok(TRAVERSE_CLOSING_DISTRICTS.includes("Kalkaska"));
  assert.ok(TRAVERSE_CLOSING_DISTRICTS.includes("Frankfort"));
}

{
  const now = new Date("2026-12-14T15:00:00.000Z"); // Detroit morning-ish
  const today = emptySchoolClosings(now);
  assert.equal(today.date, "2026-12-14");
  assert.equal(today.entries.length, 0);

  const saved = normalizeSchoolClosingsInput(
    {
      entries: [
        { district: "TCAPS", status: "closed" },
        { district: "Kingsley", status: "delay", note: "2-hour delay" },
        { district: "Not A District", status: "closed" },
        { district: "Buckley", status: "open" }, // invalid status → drop
      ],
    },
    now,
  );
  assert.equal(saved.date, "2026-12-14");
  assert.equal(saved.entries.length, 2);
  assert.equal(saved.entries[0].district, "TCAPS");
  assert.equal(saved.entries[1].district, "Kingsley");
  assert.equal(saved.entries[1].note, "2-hour delay");

  const live = schoolClosingsForDisplay(saved, now);
  assert.equal(live.today, true);
  assert.equal(live.closings?.entries.length, 2);

  const stale = schoolClosingsForDisplay(
    { ...saved, date: "2026-12-13" },
    now,
  );
  assert.equal(stale.today, false);
  assert.equal(stale.closings, null);
  assert.ok(stale.lastCheckedAt);
}

{
  const breaks = selectSchoolBreakHighlights([
    {
      title: "Spring Break",
      starts_at: "2027-03-29T12:00:00.000Z",
      district: "TCAPS",
    },
    {
      title: "PTA Bingo Night",
      starts_at: "2027-03-01T12:00:00.000Z",
      district: "TCAPS",
    },
    {
      title: "First Day of School",
      starts_at: "2026-09-02T12:00:00.000Z",
      district: "Elk Rapids",
    },
  ]);
  assert.equal(breaks.length, 2);
  assert.equal(breaks[0].title, "First Day of School");
  assert.equal(breaks[1].title, "Spring Break");
}

{
  // Chronological sort, even when calendar rows arrive out of order.
  const unsorted = selectSchoolBreakHighlights([
    {
      title: "Last Day of School",
      starts_at: "2027-06-11T12:00:00.000Z",
      district: "TCAPS",
    },
    {
      title: "Winter Break",
      starts_at: "2026-12-23T12:00:00.000Z",
      district: "TCAPS",
    },
    {
      title: "Classes resume",
      starts_at: "2027-01-04T12:00:00.000Z",
      district: "TCAPS",
    },
    {
      title: "Spring Recess; No School",
      starts_at: "2027-03-29T12:00:00.000Z",
      district: "TCAPS",
    },
  ]);
  assert.deepEqual(
    unsorted.map((i) => i.title),
    [
      "Winter Break",
      "Classes resume",
      "Spring Recess; No School",
      "Last Day of School",
    ],
  );
}

{
  // Five consecutive spring-recess days collapse to one range.
  const days = [29, 30, 31].map((d) => ({
    title: "Spring Recess; No School",
    starts_at: `2027-03-${d}T12:00:00.000Z`,
    district: "TCAPS",
  }));
  days.push(
    {
      title: "Spring Recess; No School",
      starts_at: "2027-04-01T12:00:00.000Z",
      district: "TCAPS",
    },
    {
      title: "Spring Recess; No School",
      starts_at: "2027-04-02T12:00:00.000Z",
      district: "TCAPS",
    },
  );
  const collapsed = selectSchoolBreakHighlights(days, 10);
  assert.equal(collapsed.length, 1, "spring recess collapses to one range");
  assert.equal(collapsed[0].starts_at, "2027-03-29T12:00:00.000Z");
  assert.equal(collapsed[0].ends_at, "2027-04-02T12:00:00.000Z");
  assert.equal(collapsed[0].district, "TCAPS");

  const separateDistricts = collapseSchoolBreakHighlights([
    {
      title: "Spring Recess; No School",
      starts_at: "2027-03-29T12:00:00.000Z",
      district: "TCAPS",
    },
    {
      title: "Spring Recess; No School",
      starts_at: "2027-03-30T12:00:00.000Z",
      district: "GTACS",
    },
  ]);
  assert.equal(separateDistricts.length, 2, "do not collapse across districts");

  const interleaved = collapseSchoolBreakHighlights([
    {
      title: "Spring Recess; No School",
      starts_at: "2027-03-29T12:00:00.000Z",
      district: "TCAPS",
    },
    {
      title: "Spring Recess; No School",
      starts_at: "2027-03-30T12:00:00.000Z",
      district: "GTACS",
    },
    {
      title: "Spring Recess; No School",
      starts_at: "2027-03-30T12:00:00.000Z",
      district: "TCAPS",
    },
  ]);
  const tcapsRange = interleaved.find((i) => i.district === "TCAPS");
  assert.ok(tcapsRange, "TCAPS range after interleaved districts");
  assert.equal(tcapsRange!.starts_at, "2027-03-29T12:00:00.000Z");
  assert.equal(tcapsRange!.ends_at, "2027-03-30T12:00:00.000Z");
}

{
  const links = getSchoolClosingOfficialLinks();
  assert.ok(
    links.some((l) => l.href === "https://www.9and10news.com/weather/school-closings/"),
    "9&10 official closings list",
  );
  assert.ok(
    links.some((l) => l.href === "https://upnorthlive.com/weather/closings"),
    "UpNorthLive official closings list",
  );
  assert.equal(TRAVERSE_CLOSING_OFFICIAL_LINKS.length, 3);
}

{
  // TCAPS uses "Spring Recess"; GTACS uses "spring break" — both must
  // match, and FAQ hint prefers TCAPS when present.
  const flat = [
    {
      title: "spring break begins after a full day of school",
      starts_at: "2027-03-25T12:00:00.000Z",
      district: "GTACS",
    },
    {
      title: "No school (spring break / Easter break)",
      starts_at: "2027-03-26T12:00:00.000Z",
      district: "GTACS",
    },
    {
      title: "Spring Recess; No School",
      starts_at: "2027-03-29T12:00:00.000Z",
      district: "TCAPS",
    },
  ];
  const highlights = selectSchoolBreakHighlights(flat, 20);
  assert.ok(
    highlights.some((i) => /spring recess/i.test(i.title)),
    "Spring Recess must match break highlights",
  );
  const springHits = highlights.filter((i) =>
    /spring\s*(break|recess)/i.test(i.title),
  );
  const tcapsSpring = springHits.filter((i) => i.district === "TCAPS");
  assert.equal(tcapsSpring.length, 1);
  assert.match(tcapsSpring[0].title, /Spring Recess/i);

  const preferred =
    tcapsSpring.length > 0 ? tcapsSpring : springHits;
  const hint =
    preferred
      .map((i) => `${i.district}: ${i.title}`)
      .join(". ") + ".";
  assert.match(hint, /TCAPS/);
  assert.doesNotMatch(hint, /GTACS/);

  const faqs = buildSchoolsFaqItems({
    place: "Traverse City",
    hasLiveClosings: false,
    closingSummary: null,
    springBreakHint: hint,
  });
  const springFaq = faqs.find((f) => /TCAPS spring break/i.test(f.question));
  assert.ok(springFaq);
  assert.match(springFaq!.answer, /TCAPS/);
  assert.match(springFaq!.answer, /Spring Recess/i);
  assert.doesNotMatch(springFaq!.answer, /GTACS/);

  const closedFaq = faqs.find((f) => /closed today/i.test(f.question));
  assert.ok(closedFaq);
  assert.match(closedFaq!.answer, /not been checked yet/i);
}

{
  const faqs = buildSchoolsFaqItems({
    place: "Traverse City",
    hasLiveClosings: false,
    closingSummary: null,
    springBreakHint: null,
  });
  assert.ok(faqs.some((f) => /closed today/i.test(f.question)));
  assert.ok(faqs.some((f) => /spring break/i.test(f.question)));
  assert.ok(faqs.some((f) => /school board/i.test(f.question)));
  const ld = faqPageJsonLd(faqs);
  assert.equal(ld["@type"], "FAQPage");
  assert.ok(Array.isArray(ld.mainEntity));
  assert.equal((ld.mainEntity as unknown[]).length, faqs.length);
}

{
  const data = createSeedData();
  data.school_closings = normalizeSchoolClosingsInput(
    { entries: [{ district: "TCAPS", status: "closed" }] },
    new Date("2026-12-14T15:00:00.000Z"),
  );
  const snap = buildSchoolsSnapshot(data, new Date("2026-12-14T15:00:00.000Z"));
  assert.ok(snap.closings);
  assert.equal(snap.closings?.entries[0]?.district, "TCAPS");
}

{
  const here = dirname(fileURLToPath(import.meta.url));
  const schoolsPage = readFileSync(join(here, "../src/app/schools/page.tsx"), "utf8");
  const faq = readFileSync(join(here, "../src/components/SchoolsFaq.tsx"), "utf8");
  const panel = readFileSync(
    join(here, "../src/components/SchoolClosingsPanel.tsx"),
    "utf8",
  );
  assert.equal(schoolsPage.includes("when the desk has them"), false);
  assert.equal(schoolsPage.includes("Important dates"), false);
  assert.match(schoolsPage, /important dates/);
  assert.equal(faq.includes("Important dates"), false);
  assert.equal(faq.includes("desk-reported"), false);
  assert.match(panel, /last checked/);
  assert.match(panel, /9&10|OfficialClosingLinks|getSchoolClosingOfficialLinks/);
  assert.equal(panel.includes("not checked yet today"), false);
}

console.log("test-school-closings: ok");
