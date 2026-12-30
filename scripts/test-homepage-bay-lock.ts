/**
 * Dry-run / unit checks: homepage Around prefers hard news by default,
 * syncs Desk-locked morning-letter cards (8–10 target), and Desk can lock
 * today’s homepage edition bay independent of the morning letter.
 *
 *   npx tsx scripts/test-homepage-bay-lock.ts
 *   npm run test:homepage-bay-lock
 */
import assert from "node:assert/strict";
import {
  isLifestyleJunk,
  looksLikeCrimeOrFire,
  looksLikeHardNews,
} from "../src/lib/around";
import {
  BAY_AROUND_MAX,
  buildEditionSnapshot,
  detroitDateKey,
} from "../src/lib/editions";
import {
  buildEmailEditionSnapshot,
  HOME_AROUND_TARGET_MAX,
  HOME_AROUND_TARGET_MIN,
  selectFreshAroundTheBay,
  selectHomeAroundTheBay,
} from "../src/lib/email-editions";
import { buildHomeSnapshot } from "../src/lib/public-snapshots";
import { clusterStories } from "../src/lib/pull/cluster";
import type {
  AppData,
  EditionSnapshot,
  EditionStoryCard,
  EmailEditionSnapshot,
  EmailStoryCard,
  Source,
  Story,
} from "../src/lib/types";

const saturday = new Date("2026-09-12T15:00:00.000Z");
const todayKey = detroitDateKey(saturday);

function src(id: string, name: string, homepage: string): Source {
  return {
    id,
    name,
    beat_id: "beat_news",
    homepage,
    feed_url: null,
    pull_method: "rss",
    enabled: true,
    notes: "",
  };
}

const sources: Source[] = [
  src("src_ipr", "IPR News", "https://www.interlochenpublicradio.org"),
  src("src_glenarbor_sun", "Glen Arbor Sun", "https://glenarborsun.com"),
  src("src_re", "Record-Eagle", "https://www.record-eagle.com"),
  src("src_ticker", "The Ticker", "https://www.traverseticker.com"),
  src("src_stella", "Stella’s", "https://stellas.com"),
  src("src_metrofire", "Metro Fire", "https://metrofire.com"),
  src("src_910", "9&10 News", "https://www.9and10news.com"),
];

function story(input: {
  id: string;
  title: string;
  url: string;
  source_id: string;
  published_at: string;
  dek?: string;
}): Story {
  return {
    id: input.id,
    title: input.title,
    dek: input.dek ?? "",
    url: input.url,
    source_id: input.source_id,
    published_at: input.published_at,
    byline: null,
    is_original: false,
    slug: null,
    image_url: null,
    body: null,
  };
}

const fridaySoft: EditionSnapshot = {
  date: "2026-09-11",
  captured_at: "2026-09-11T12:00:00.000Z",
  lead: null,
  around: [
    {
      title: "Metro Fire hosts 9/11 memorial ceremony",
      dek: "Annual remembrance.",
      url: "https://metrofire.com/9-11-memorial-2026/",
      published_at: "2026-09-11T10:00:00.000Z",
      sources: ["Metro Fire"],
      byline: null,
      slug: null,
      is_original: false,
    },
    {
      title: "Stella’s fall lifestyle roundup",
      dek: "Soft features.",
      url: "https://stellas.com/fall-lifestyle-2026/",
      published_at: "2026-09-11T09:00:00.000Z",
      sources: ["Stella’s"],
      byline: null,
      slug: null,
      is_original: false,
    },
  ],
  events: [],
  civic: [],
};

const stories: Story[] = [
  story({
    id: "soft_memorial",
    title: "Metro Fire hosts 9/11 memorial ceremony",
    url: "https://metrofire.com/9-11-memorial-2026/",
    source_id: "src_metrofire",
    published_at: "2026-09-11T10:00:00.000Z",
  }),
  story({
    id: "soft_stella",
    title: "Stella’s fall lifestyle roundup",
    url: "https://stellas.com/fall-lifestyle-2026/",
    source_id: "src_stella",
    published_at: "2026-09-11T09:00:00.000Z",
  }),
  story({
    id: "soft_farm",
    title: "Farm stand features heirloom tomatoes this week",
    url: "https://stellas.com/farm-heirloom-tomatoes/",
    source_id: "src_stella",
    published_at: "2026-09-12T08:00:00.000Z",
  }),
  story({
    id: "hard_garfield",
    title:
      "Garfield Township puts a 1-year ban on data centers, cryptocurrency mining",
    url: "https://www.interlochenpublicradio.org/2026/09/12/garfield-ban/",
    source_id: "src_ipr",
    published_at: "2026-09-12T14:00:00.000Z",
  }),
  story({
    id: "hard_housing",
    title:
      "Work in Leelanau Co. but can't afford to live there? Housing advocates want to hear from you",
    url: "https://www.interlochenpublicradio.org/2026/09/12/leelanau-housing/",
    source_id: "src_ipr",
    published_at: "2026-09-12T13:30:00.000Z",
  }),
  story({
    id: "hard_flood",
    title: "FEMA flood aid deadlines approach for April flooding victims",
    url: "https://www.interlochenpublicradio.org/2026/09/12/fema-aid/",
    source_id: "src_ipr",
    published_at: "2026-09-12T13:00:00.000Z",
  }),
  story({
    id: "hard_treasurer",
    title: "Grand Traverse treasurer under oath on midyear shortfall",
    url: "https://www.record-eagle.com/treasurer-oath",
    source_id: "src_re",
    published_at: "2026-09-12T12:30:00.000Z",
  }),
  story({
    id: "hard_zoning",
    title: "City zoning board weighs housing ordinance changes Monday",
    url: "https://www.traverseticker.com/news/zoning-housing-ordinance/",
    source_id: "src_ticker",
    published_at: "2026-09-12T12:00:00.000Z",
  }),
  story({
    id: "hard_crash",
    title: "Fatal crash closes M-72 near Acme Friday night",
    url: "https://www.9and10news.com/2026/09/12/m72-fatal/",
    source_id: "src_910",
    published_at: "2026-09-12T11:00:00.000Z",
  }),
  story({
    id: "hard_parking",
    title: "City considers downtown parking rate changes this fall",
    url: "https://www.traverseticker.com/news/parking-rate-changes/",
    source_id: "src_ticker",
    published_at: "2026-09-12T11:30:00.000Z",
  }),
  story({
    id: "hard_budget",
    title: "County board reviews midyear budget amendments Tuesday",
    url: "https://www.record-eagle.com/county-budget-amendments",
    source_id: "src_re",
    published_at: "2026-09-12T11:15:00.000Z",
  }),
  story({
    id: "hard_survey",
    title: "Traverse City launches housing survey for renters and owners",
    url: "https://www.interlochenpublicradio.org/2026/09/12/housing-survey/",
    source_id: "src_ipr",
    published_at: "2026-09-12T10:45:00.000Z",
  }),
  story({
    id: "hard_lawsuit",
    title: "Lawsuit challenges township short-term rental ordinance",
    url: "https://www.traverseticker.com/news/str-lawsuit/",
    source_id: "src_ticker",
    published_at: "2026-09-12T10:30:00.000Z",
  }),
  story({
    id: "hard_spill",
    title: "State probes fuel spill near Boardman River boat launch",
    url: "https://www.interlochenpublicradio.org/2026/09/12/boardman-spill/",
    source_id: "src_ipr",
    published_at: "2026-09-12T10:15:00.000Z",
  }),
  story({
    id: "food_lovina",
    title:
      "Lovina's Amish Kitchen: Lovina remembers Mose and reflects on life’s changing seasons",
    url: "https://www.record-eagle.com/news/food/lovinas-amish-kitchen-mose/article_abc.html",
    source_id: "src_re",
    published_at: "2026-09-12T09:45:00.000Z",
  }),
  story({
    id: "food_loaves",
    title: "5Loaves2Fish dishes out nourishment for body and soul",
    url: "https://www.record-eagle.com/news/food/5loaves2fish-leland/article_def.html",
    source_id: "src_re",
    published_at: "2026-09-12T09:30:00.000Z",
  }),
  story({
    id: "fire_metz",
    title: "Fatal house fire kills one in Metz Township",
    url: "https://www.9and10news.com/2026/09/12/metz-house-fire/",
    source_id: "src_910",
    published_at: "2026-09-12T09:00:00.000Z",
  }),
  story({
    id: "boil_union",
    title: "Boil water advisory issued for parts of Union Township",
    url: "https://www.9and10news.com/2026/09/12/union-boil-water/",
    source_id: "src_910",
    published_at: "2026-09-12T09:10:00.000Z",
    dek: "Advisory after water service was shut off along Remus Road.",
  }),
  story({
    id: "crash_ludington",
    title: "Ludington woman critically injured after being struck by car on U.S. 10",
    url: "https://www.9and10news.com/2026/09/12/ludington-us10/",
    source_id: "src_910",
    published_at: "2026-09-12T08:50:00.000Z",
    dek: "Critically injured after being struck by a vehicle while crossing U.S. 10.",
  }),
  story({
    id: "outage_garfield",
    title: "Power outage hits parts of Garfield Township after high winds",
    url: "https://www.9and10news.com/2026/09/12/garfield-outage/",
    source_id: "src_910",
    published_at: "2026-09-12T08:40:00.000Z",
  }),
  story({
    id: "polka",
    title: "Cedar Polka Fest dances August away",
    url: "https://glenarborsun.com/cedar-polka-fest-dances-august-away/",
    source_id: "src_glenarbor_sun",
    published_at: "2026-09-12T10:00:00.000Z",
  }),
];

assert.equal(
  isLifestyleJunk({
    title:
      "Lovina's Amish Kitchen: Lovina remembers Mose and reflects on life’s changing seasons",
    url: "https://www.record-eagle.com/news/food/lovinas-amish-kitchen-mose/article_abc.html",
  }),
  true,
  "Lovina food column is lifestyle junk",
);
assert.equal(
  isLifestyleJunk({
    title: "5Loaves2Fish dishes out nourishment for body and soul",
    url: "https://www.record-eagle.com/news/food/5loaves2fish-leland/article_def.html",
  }),
  true,
  "5Loaves2Fish food column is lifestyle junk",
);
assert.equal(
  looksLikeCrimeOrFire({
    title: "Fatal house fire kills one in Metz Township",
  }),
  true,
  "fatal house fire is crime/fire",
);
assert.equal(
  looksLikeCrimeOrFire({
    title: "Fatal crash closes M-72 near Acme Friday night",
  }),
  true,
  "fatal crash is crime/fire for homepage backfill",
);
assert.equal(
  looksLikeCrimeOrFire({
    title: "Boil water advisory issued for parts of Union Township",
    dek: "The Charter Township of Union has issued a boil water advisory after a loss of water pressure.",
  }),
  true,
  "boil water advisory is alert wire for homepage backfill",
);
assert.equal(
  looksLikeCrimeOrFire({
    title: "Ludington woman critically injured after being struck by car on U.S. 10",
    dek: "A 56-year-old Ludington woman was critically injured after being struck by a vehicle.",
  }),
  true,
  "critical-injury pedestrian crash is crime wire for homepage backfill",
);
assert.equal(
  looksLikeCrimeOrFire({
    title: "Power outage hits parts of Garfield Township after high winds",
  }),
  true,
  "power outage is alert wire for homepage backfill",
);
assert.equal(
  looksLikeCrimeOrFire({
    title: "Road closed on US-31 near Acme for overnight paving",
  }),
  true,
  "road closure alert is dropped from homepage bay backfill",
);
assert.equal(
  looksLikeCrimeOrFire({
    title: "Michigan gas prices could increase as fuel tax rises Jan. 1",
  }),
  false,
  "routine policy story is not alert/crime wire",
);

const data = {
  stories,
  sources,
  events: [],
  athletics: [],
  editions: [fridaySoft],
  email_editions: [],
  school_days: [],
  subscribers: [],
} as unknown as AppData;

const clusters = clusterStories(data.stories, data.sources);
const bay = selectFreshAroundTheBay(clusters, data.editions, saturday);
const bayTitles = bay.map((c) => c.title);
const bayUrls = bay.map((c) => c.url);

assert.ok(
  !bayUrls.some((u) => u.includes("9-11-memorial")),
  "Friday memorial must not return on Saturday bay",
);
assert.ok(
  !bayUrls.some((u) => u.includes("fall-lifestyle")),
  "Friday Stella lifestyle must not return on Saturday bay",
);

const hardUpFront = bay.slice(0, 5);
const hardCount = hardUpFront.filter((c) => looksLikeHardNews(c)).length;
assert.ok(
  hardCount >= 4,
  `top of Saturday bay should be hard-news-forward, got ${hardCount}/5: ${hardUpFront.map((c) => c.title).join(" | ")}`,
);

const home = buildHomeSnapshot(data, saturday);
assert.ok(
  !home.around.some((c) => /9\/11 memorial|fall lifestyle/i.test(c.title)),
  "public homepage drops Friday soft leftovers",
);
assert.ok(
  home.around.some((c) => /data centers|Garfield/i.test(c.title)),
  "public homepage surfaces Garfield ban",
);
assert.ok(
  home.around.length >= HOME_AROUND_TARGET_MIN,
  `homepage bay targets ≥${HOME_AROUND_TARGET_MIN} cards, got ${home.around.length}`,
);
assert.ok(
  home.around.length <= HOME_AROUND_TARGET_MAX,
  `homepage bay caps at ${HOME_AROUND_TARGET_MAX} cards, got ${home.around.length}`,
);
assert.ok(
  !home.around.some((c) =>
    /lovina|5loaves2fish|metz township|fatal crash|boil water|critically injured|power outage|road closed/i.test(
      c.title,
    ),
  ),
  "homepage auto bay drops food columns, house fire, fatal/critical crashes, and alert wire",
);
assert.ok(
  !home.around.some((c) => /\/news\/food\//i.test(c.url)),
  "homepage auto bay drops Record-Eagle /news/food/ paths",
);

const edition = buildEditionSnapshot(data, saturday);
assert.ok(!edition.around_locked, "auto edition is unlocked");
assert.ok(
  edition.around.some((c) => /FEMA|flood/i.test(c.title)),
  "edition snapshot prefers flood aid hard news",
);
assert.deepEqual(
  edition.around.map((c) => c.url),
  home.around.map((c) => c.url),
  "unlocked edition Around matches homepage mixer URLs",
);
assert.ok(
  edition.around.length <= HOME_AROUND_TARGET_MAX,
  `unlocked edition bay caps at homepage max ${HOME_AROUND_TARGET_MAX}`,
);
assert.ok(
  !edition.around.some((c) =>
    /lovina|5loaves2fish|metz township|fatal crash|boil water|critically injured|power outage|road closed/i.test(
      c.title,
    ),
  ),
  "unlocked edition auto bay drops food columns, house fire, fatal/critical crashes, and alert wire",
);

// Desk lock: custom short slate wins on homepage + edition rebuild/pull path.
const deskAround: EditionStoryCard[] = [
  {
    title: "City zoning board weighs housing ordinance changes Monday",
    dek: "",
    url: "https://www.traverseticker.com/news/zoning-housing-ordinance/",
    published_at: "2026-09-12T12:00:00.000Z",
    sources: ["The Ticker"],
    byline: null,
    slug: null,
    is_original: false,
  },
  {
    title: "Fatal crash closes M-72 near Acme Friday night",
    dek: "",
    url: "https://www.9and10news.com/2026/09/12/m72-fatal/",
    published_at: "2026-09-12T11:00:00.000Z",
    sources: ["9&10 News"],
    byline: null,
    slug: null,
    is_original: false,
  },
];

const lockedEdition = buildEditionSnapshot(data, saturday, {
  around: deskAround,
  around_locked: true,
});
assert.equal(lockedEdition.around_locked, true);
assert.equal(lockedEdition.around.length, 2);
assert.equal(lockedEdition.around[0].url, deskAround[0].url);

const dataWithLock = {
  ...data,
  editions: [fridaySoft, lockedEdition],
} as unknown as AppData;

const lockedHome = buildHomeSnapshot(dataWithLock, saturday);
assert.equal(lockedHome.around.length, 2, "locked homepage uses Desk length");
assert.equal(lockedHome.around[0].url, deskAround[0].url);
assert.equal(lockedHome.around[1].url, deskAround[1].url);

// Pull-path survival: rebuild with prior lock keeps Desk around.
const afterPull = buildEditionSnapshot(dataWithLock, saturday, {
  around: lockedEdition.around,
  around_locked: true,
});
assert.equal(afterPull.around_locked, true);
assert.equal(afterPull.around[0].url, deskAround[0].url);

// Letter lock stays independent — locked homepage must not force letter around.
const letter: EmailEditionSnapshot = buildEmailEditionSnapshot(
  dataWithLock,
  saturday,
);
assert.ok(!letter.around_locked, "letter stays auto when only homepage locked");
assert.ok(
  letter.around.some((c) => /Garfield|data centers/i.test(c.title)),
  "letter still auto-picks hard news",
);
assert.ok(
  letter.around.length <= 6,
  "letter Around cap unchanged",
);

const unlocked = buildEditionSnapshot(dataWithLock, saturday, {
  around_locked: false,
});
assert.ok(!unlocked.around_locked);
assert.ok(
  unlocked.around.length > 2,
  "reset to auto rebuilds a fuller hard-news bay",
);
assert.ok(unlocked.around.length <= BAY_AROUND_MAX);

// Morning-letter lock seeds homepage Around, then hard-news backfill to 8–10.
const letterAround: EmailStoryCard[] = [
  {
    title:
      "Garfield Township puts a 1-year ban on data centers, cryptocurrency mining",
    dek: "",
    url: "https://www.interlochenpublicradio.org/2026/09/12/garfield-ban/",
    sources: ["IPR News"],
  },
  {
    title:
      "Work in Leelanau Co. but can't afford to live there? Housing advocates want to hear from you",
    dek: "",
    url: "https://www.interlochenpublicradio.org/2026/09/12/leelanau-housing/",
    sources: ["IPR News"],
  },
  {
    title: "FEMA flood aid deadlines approach for April flooding victims",
    dek: "",
    url: "https://www.interlochenpublicradio.org/2026/09/12/fema-aid/",
    sources: ["IPR News"],
  },
  {
    title: "Grand Traverse treasurer under oath on midyear shortfall",
    dek: "",
    url: "https://www.record-eagle.com/treasurer-oath",
    sources: ["Record-Eagle"],
  },
  {
    title: "City considers downtown parking rate changes this fall",
    dek: "",
    url: "https://www.traverseticker.com/news/parking-rate-changes/",
    sources: ["The Ticker"],
  },
  {
    title: "County board reviews midyear budget amendments Tuesday",
    dek: "",
    url: "https://www.record-eagle.com/county-budget-amendments",
    sources: ["Record-Eagle"],
  },
];

const letterLockedLead: EmailStoryCard = {
  title: "City zoning board weighs housing ordinance changes Monday",
  dek: "",
  url: "https://www.traverseticker.com/news/zoning-housing-ordinance/",
  sources: ["The Ticker"],
};

const dataWithLetterLock = {
  ...data,
  email_editions: [
    {
      date: todayKey,
      captured_at: saturday.toISOString(),
      lead: letterLockedLead,
      around: letterAround,
      alerts: [],
      tonight: [],
      civic: [],
      sports: [],
      lead_locked: true,
      around_locked: true,
    } satisfies EmailEditionSnapshot,
  ],
} as unknown as AppData;

const letterSyncedHome = buildHomeSnapshot(dataWithLetterLock, saturday);
assert.equal(
  letterSyncedHome.around[0]?.url,
  letterLockedLead.url,
  "locked non-original letter lead leads homepage Around",
);
for (const card of letterAround) {
  assert.ok(
    letterSyncedHome.around.some((c) => c.url === card.url),
    `letter Around card must appear on homepage: ${card.title}`,
  );
}
assert.ok(
  letterSyncedHome.around.length >= HOME_AROUND_TARGET_MIN,
  `letter-synced homepage fills to ≥${HOME_AROUND_TARGET_MIN}, got ${letterSyncedHome.around.length}`,
);
assert.ok(
  letterSyncedHome.around.length <= HOME_AROUND_TARGET_MAX,
  `letter-synced homepage caps at ${HOME_AROUND_TARGET_MAX}, got ${letterSyncedHome.around.length}`,
);
assert.ok(
  !letterSyncedHome.around.some((c) =>
    /lovina|5loaves2fish|metz township|fatal crash/i.test(c.title),
  ),
  "letter-synced backfill still drops food columns / fire / fatal crash",
);
const aroundUrls = letterSyncedHome.around.map((c) => c.url);
assert.equal(
  new Set(aroundUrls).size,
  aroundUrls.length,
  "letter-synced homepage dedupes seeded + backfill cards",
);

const homeSelect = selectHomeAroundTheBay(
  clusterStories(dataWithLetterLock.stories, dataWithLetterLock.sources),
  dataWithLetterLock.editions,
  dataWithLetterLock.email_editions,
  saturday,
);
assert.equal(homeSelect.seeded.length, 7, "lead + 6 around seeds");
assert.ok(
  homeSelect.seeded.length + homeSelect.backfill.length >=
    HOME_AROUND_TARGET_MIN,
);

// Explicit homepage edition lock still wins over letter lock.
const dataBothLocks = {
  ...dataWithLetterLock,
  editions: [fridaySoft, lockedEdition],
} as unknown as AppData;
const homepageWins = buildHomeSnapshot(dataBothLocks, saturday);
assert.equal(homepageWins.around.length, 2);
assert.equal(homepageWins.around[0].url, deskAround[0].url);

console.log("test-homepage-bay-lock: ok");
console.log(
  `  auto bay (${bay.length}): ${bayTitles.slice(0, 6).join(" · ")}`,
);
console.log(
  `  home auto (${home.around.length}): ${home.around
    .map((c) => c.title)
    .slice(0, 4)
    .join(" · ")}`,
);
console.log(
  `  letter-synced (${letterSyncedHome.around.length}): seeded ${homeSelect.seeded.length} + backfill ${homeSelect.backfill.length}`,
);
console.log(`  todayKey=${todayKey}`);
