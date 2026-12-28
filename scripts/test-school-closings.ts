/**
 * School closings + /schools SEO helpers.
 * Run: npx tsx scripts/test-school-closings.ts
 */
import assert from "node:assert/strict";
import { buildSchoolsFaqItems } from "../src/components/SchoolsFaq";
import { faqPageJsonLd, schoolsHubJsonLd } from "../src/lib/json-ld";
import {
  publicMetaDescriptions,
  publicTitleSegments,
} from "../src/lib/page-meta";
import { buildSchoolsSnapshot } from "../src/lib/public-snapshots";
import {
  emptySchoolClosings,
  normalizeSchoolClosingsInput,
  schoolClosingsForDisplay,
  selectSchoolBreakHighlights,
  TRAVERSE_CLOSING_DISTRICTS,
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
  assert.equal(breaks[0].title, "Spring Break");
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

console.log("test-school-closings: ok");
