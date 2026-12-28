/**
 * SiteConfig + city seed isolation.
 * Run: npm run test:site-config
 */
import { createSeedData } from "../src/lib/data/seed";
import { resetSeedCatalog } from "../src/lib/data/store";
import {
  publicPageMeta,
  publicTitleSegments,
  withBrandTitle,
} from "../src/lib/page-meta";
import { buildSchoolsSnapshot } from "../src/lib/public-snapshots";
import {
  getSite,
  resetSiteCache,
  siteWordmark,
} from "../src/lib/sites";
import {
  emptySectionHeaders,
  isSectionHeaderId,
  resolveHomeHero,
} from "../src/lib/section-headers";
import { schoolItemsFromEvents } from "../src/lib/schools";
import { isAlertSource, isSchoolCalSource } from "../src/lib/source-lanes";

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

function setSite(id: string) {
  process.env.SITE_ID = id;
  process.env.NEXT_PUBLIC_SITE_ID = id;
  resetSiteCache();
  resetSeedCatalog();
}

setSite("traverse");
assert(getSite().id === "traverse", "default site is traverse");
assert(siteWordmark() === "traverse.news", "TC wordmark");
assert(getSite().aroundLabel === "Around the bay", "TC around label");
assert(
  getSite().pageCopy.comingUpDek.includes("around the bay"),
  "TC coming-up dek keeps the bay",
);
assert(
  getSite().pageCopy.letterGreetingLead.includes("the bay"),
  "TC letter greeting keeps the bay",
);
assert(getSite().letterPreviewOnly === false, "TC letter is not preview-only");
assert(getSite().weather?.gridId === "APX", "TC weather is NWS APX");
assert(getSite().weather?.gridX === 29 && getSite().weather?.gridY === 46, "TC grid 29,46");
assert(isSectionHeaderId("home"), "home is a Desk photo slot");
assert(emptySectionHeaders().home === null, "home starts empty");
assert(
  resolveHomeHero(null).src === "/art/bay-hero.jpg",
  "empty home slot uses shipped bay masthead",
);
const homeOverride = resolveHomeHero({
  src: "/media/section/home?v=1",
  alt: "Custom bay",
  updated_at: "2026-09-08T00:00:00.000Z",
});
assert(
  homeOverride.src.includes("/media/section/home"),
  "Desk home photo wins over shipped masthead",
);
assert(
  getSite().hero.dek ===
    "One tab for the bay: news, nights out, civic, sports, and schools.",
  "TC hero dek is Nick's One-tab line",
);
const tc = createSeedData();
assert(
  tc.sources.some((s) => s.id === "src_ticker"),
  "TC seed has Ticker",
);
assert(
  !tc.sources.some((s) => s.id === "src_michigandaily"),
  "TC seed has no Michigan Daily",
);
const ticker = tc.sources.find((s) => s.id === "src_ticker");
assert(ticker?.lane === "wire", "Ticker has lane wire");
assert(ticker?.family === "eyes-only", "Ticker is eyes-only family");
assert(isAlertSource(undefined, "src_gt911"), "TC alert fallback");
assert(isAlertSource(undefined, "src_gtcrc"), "TC GTCRC alert fallback");
assert(isAlertSource(undefined, "src_bata_fb"), "TC BATA FB alert fallback");
assert(
  getSite().alertSources.some((s) => s.id === "src_gtcrc"),
  "TC Desk alert picker includes GTCRC",
);
assert(
  getSite().alertSources.some((s) => s.id === "src_bata_fb"),
  "TC Desk alert picker includes BATA FB",
);

setSite("ann-arbor");
assert(getSite().id === "ann-arbor", "AA site id");
assert(siteWordmark() === "a2.news", "AA wordmark");
assert(
  resolveHomeHero(null).src === "",
  "AA empty home slot has no shipped photo",
);
assert(getSite().aroundLabel === "Around town", "AA around label");
assert(
  !getSite().pageCopy.comingUpDek.includes("bay"),
  "AA coming-up dek must not say bay",
);
assert(
  getSite().pageCopy.comingUpDek.includes("around town"),
  "AA coming-up dek says around town",
);
assert(
  !getSite().pageCopy.letterGreetingLead.includes("bay"),
  "AA letter greeting must not say bay",
);
assert(
  !getSite().pageCopy.showsDek.includes("bay"),
  "AA shows dek must not say bay",
);
assert(
  !getSite().pageCopy.sportsDek.includes("9&10"),
  "AA sports dek is not Traverse desks",
);
assert(
  getSite().sportsBeatLinks.some((l) => l.href.includes("pioneerathletics")),
  "AA sports rail is HS athletics",
);
assert(
  !getSite().showsVenueLinks.some((l) => l.href.includes("oldtownplayhouse")),
  "AA shows rail is not Traverse venues",
);
assert(getSite().letterPreviewOnly === true, "AA letter is preview-only");
assert(getSite().reservedPlaces.includes("Dexter"), "Dexter reserved");
assert(getSite().reservedPlaces.includes("Ypsilanti"), "Ypsilanti reserved");
assert(getSite().reservedPlaces.includes("Saline"), "Saline reserved");
assert(getSite().reservedPlaces.includes("Chelsea"), "Chelsea reserved");
assert(
  getSite().regionPhrase.includes("Washtenaw"),
  "AA region is Washtenaw County",
);
const aa = createSeedData();
assert(
  aa.sources.some((s) => s.id === "src_michigandaily"),
  "AA seed has Michigan Daily",
);
assert(
  aa.sources.some((s) => s.id === "src_suntimes" && s.place === "Dexter"),
  "AA seed has Dexter Sun Times",
);
assert(
  aa.sources.some((s) => s.id === "src_saline_summit" && s.place === "Saline"),
  "AA seed has Saline Summit",
);
assert(
  aa.sources.some((s) => s.id === "src_ypsi_news" && s.family === "official"),
  "AA seed has City of Ypsilanti official news",
);
assert(
  aa.sources.some((s) => s.id === "src_saline_news" && s.family === "official"),
  "AA seed has City of Saline official news",
);
assert(
  aa.sources.some((s) => s.id === "src_chelsea_news" && s.family === "official"),
  "AA seed has City of Chelsea official news",
);
assert(
  aa.sources.some((s) => s.id === "src_pulp" && s.feed_url?.includes("aadl.org/pulp")),
  "AA seed has AADL Pulp",
);
assert(
  aa.sources.some((s) => s.id === "src_theride" && s.pull_method === "html"),
  "AA seed has TheRide HTML news",
);
assert(
  aa.sources.some(
    (s) =>
      s.id === "src_milan_ath" && s.feed_url?.includes("milanbigreds.org/Events"),
  ),
  "AA Milan athletics is milanbigreds.org, not Indiana EventLink /s/milan",
);
assert(
  aa.sources.some((s) => s.id === "src_lincoln_cal" && s.pull_method === "ics"),
  "AA seed has Lincoln Consolidated ICS",
);
assert(
  aa.sources.some((s) => s.id === "src_michigandaily_aa"),
  "AA seed has Michigan Daily city section",
);
assert(
  !aa.sources.some((s) => s.pull_method === ("civicengage" as never)),
  "AA seed does not invent a civicengage pull method",
);
assert(
  aa.sources.length >= 65,
  "AA seed grew past the first 45 Washtenaw desks",
);
assert(isSchoolCalSource(undefined, "src_lincoln_cal"), "Lincoln calendar lane");
assert(
  aa.sources.some((s) => s.id === "src_ycs_cal" && s.lane === "school_cal"),
  "AA seed has YCS calendar",
);
assert(isSchoolCalSource(undefined, "src_ycs_cal"), "YCS calendar lane");
assert(isSchoolCalSource(undefined, "src_saline_cal"), "Saline calendar lane");
const salineCal = aa.sources.find((s) => s.id === "src_saline_cal");
assert(salineCal?.pull_method === "ics", "Saline calendar is public Google ICS");
const pioneerAth = aa.sources.find((s) => s.id === "src_pioneer_ath");
assert(
  pioneerAth?.feed_url?.includes("pioneerathletics.net/Events"),
  "Pioneer athletics is EventLink Events, not Arbiter",
);
assert(isSchoolCalSource(undefined, "src_chelsea_cal"), "Chelsea calendar lane");
assert(
  aa.sources.some((s) => s.id === "src_ark_events" && s.lane === "events"),
  "AA seed has Ark events (not shows id)",
);
assert(
  aa.sources.some((s) => s.id === "src_ums_events" && s.lane === "events"),
  "AA seed has UMS season listing",
);
assert(
  aa.sources.some((s) => s.id === "src_marquee_shows" && s.lane === "shows"),
  "AA seed has Marquee film showtimes",
);
assert(
  aa.sources.some((s) => s.id === "src_wemu_sports" && s.beat_id === "beat_sports"),
  "AA seed has WEMU sports headlines",
);
assert(
  aa.sources.some((s) => s.id === "src_encore_shows" && s.place === "Dexter"),
  "AA seed has Encore Theatre in Dexter",
);
assert(
  getSite().showsVenueLinks.some((l) => l.href.includes("theencoretheatre.org")),
  "AA shows rail includes Encore",
);
assert(
  aa.sources.some((s) => s.id === "src_marquee_events" && s.lane === "events"),
  "AA seed has Marquee live events",
);
assert(
  aa.sources.some((s) => s.id === "src_a2_news" && s.family === "official"),
  "AA city news is official family",
);
const dexter = aa.sources.find((s) => s.id === "src_dexter_cal");
assert(
  dexter?.homepage?.includes("dexterschools.org"),
  "Dexter calendar is dexterschools.org, not Utah dcsd.org",
);
assert(dexter?.pull_method === "ics", "Dexter calendar is Finalsite ICS");
assert(
  dexter?.feed_url?.includes("calendar-manager/events.ics"),
  "Dexter calendar uses the public Finalsite ICS feed",
);
assert(
  aa.sources.find((s) => s.id === "src_aadl_events")?.feed_url?.includes(
    "events-feed/upcoming",
  ),
  "AADL uses the Drupal upcoming feed",
);
assert(
  aa.sources
    .find((s) => s.id === "src_washtenaw_calendar")
    ?.feed_url?.includes("civicclerk.com"),
  "Washtenaw civic uses CivicClerk OData",
);
assert(
  getSite().eventsHandoffs.some((l) => l.href.includes("annarbor.org")),
  "AA events handoffs include Visit AA",
);
assert(
  getSite().civicHandoffs.some((l) => l.href.includes("legistar")),
  "AA civic handoffs include Legistar",
);
assert(
  !aa.sources.some((s) => s.id === "src_ticker"),
  "AA seed must not include Traverse Ticker",
);
assert(
  aa.stories.length === 0 && aa.events.length === 0,
  "AA seed invents no stories or events",
);
assert(isSchoolCalSource(undefined, "src_aaps_cal"), "AAPS calendar lane");
assert(isAlertSource(undefined, "src_a2_police_news"), "AA police alert lane");

const dailySports = aa.sources.find((s) => s.id === "src_michigandaily_sports");
assert(!dailySports, "Do not seed U-M sports firehose");

const schoolFromIcs = schoolItemsFromEvents([
  {
    id: "evt_test",
    title: "Labor Day — No School",
    starts_at: "2026-09-07T04:00:00.000Z",
    place: "AAPS",
    url: "https://www.a2schools.org/",
    source_id: "src_aaps_cal",
  },
  {
    id: "evt_pta",
    title: "PTO Ice Cream Social",
    starts_at: "2026-09-08T22:00:00.000Z",
    place: "AAPS",
    url: null,
    source_id: "src_aaps_cal",
  },
]);
assert(
  schoolFromIcs.length === 1 && schoolFromIcs[0].district === "AAPS",
  "AAPS ICS important dates land on /schools",
);

const emptySchools = buildSchoolsSnapshot(aa);
const emptyNames = emptySchools.districts.map((d) => d.district);
assert(
  ["AAPS", "Ypsilanti", "Saline", "Chelsea", "Dexter"].every((name) =>
    emptyNames.includes(name),
  ),
  "AA /schools lists every Washtenaw district before dates are imported",
);
assert(
  emptySchools.districts.find((d) => d.district === "Ypsilanti")
    ?.calendarUrl?.includes("ycschools.us"),
  "Ypsilanti empty tab still links Full calendar",
);
assert(
  emptySchools.districts.find((d) => d.district === "Saline")
    ?.calendarUrl?.includes("salineschools.org"),
  "Saline empty tab still links Full calendar",
);
assert(
  emptySchools.districts.find((d) => d.district === "Chelsea")
    ?.calendarUrl?.includes("chelseaschools.org"),
  "Chelsea empty tab still links Full calendar",
);

setSite("traverse");
const tcSchools = buildSchoolsSnapshot(tc);
assert(
  tcSchools.districts.length === 0,
  "Traverse /schools still hides empty districts",
);

// Public page titles (SEO) — place from site config, brand via wordmark.
setSite("traverse");
{
  const t = publicTitleSegments();
  assert(
    t.home === "Traverse City News Today | Local MI News – traverse.news",
    "TC home title",
  );
  assert(t.home.length <= 60, "TC home title under ~60 chars");
  assert(t.events === "Events in Traverse City", "TC events title");
  assert(t.sports === "Prep sports in Traverse City", "TC sports title");
  assert(
    t.schools === "Traverse City Schools: Closings, TCAPS & Area Calendars",
    "TC schools title",
  );
  assert(t.civic === "Civic calendar · Traverse City", "TC civic title");
  assert(t.shows === "Movies & theatre · Traverse City", "TC shows title");
  assert(t.local === "Useful local · Traverse City", "TC local title");
  assert(t.about === "About", "TC about segment (no doubled brand)");
  assert(t.email === "Morning email · Traverse City", "TC email title");
  assert(t.emailArchive === "Past morning emails", "TC email archive title");
  assert(t.editions === "Daily editions · Traverse City", "TC editions title");
  assert(t.tips === "Send a tip · Traverse City", "TC tips title");
  assert(t.search === "Search", "TC search title stays short");
  assert(t.results === "Event results · Traverse City", "TC results title");
  const aboutMeta = publicPageMeta(t.about);
  assert(aboutMeta.title === "About", "about metadata title segment");
  assert(
    (aboutMeta.openGraph as { title?: string })?.title ===
      "About · traverse.news",
    "about og:title includes brand once",
  );
  assert(
    withBrandTitle(t.events) === "Events in Traverse City · traverse.news",
    "events branded title",
  );
}

setSite("ann-arbor");
{
  const t = publicTitleSegments();
  assert(
    t.home === "Ann Arbor News Today | Local MI News – a2.news",
    "AA home title",
  );
  assert(t.events === "Events in Ann Arbor", "AA events uses place, not TC");
  assert(
    !t.civic.includes("Traverse"),
    "AA titles must not hardcode Traverse City",
  );
  assert(
    withBrandTitle(t.tips) === "Send a tip · Ann Arbor · a2.news",
    "AA tips branded title",
  );
}

setSite("traverse");

console.log("test-site-config: ok");
