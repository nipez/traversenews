/**
 * Entity follow-up detection: Dec 2026 misses + same-town negatives.
 *
 *   npm run test:same-story-followup
 */
import assert from "node:assert/strict";
import {
  cardMatchKind,
  findPastEditionAppearances,
  formatPastRunFlag,
} from "../src/lib/desk-letter-cards";
import {
  FOLLOWUP_LOOKBACK_DAYS,
  SAME_STORY_LOOKBACK_DAYS,
  buildEmailEditionSnapshot,
  collectPastBayExclusion,
  wasExcludedByPastBay,
} from "../src/lib/email-editions";
import { textsLikelyFollowUp } from "../src/lib/same-story";
import type {
  AppData,
  EmailEditionSnapshot,
  Source,
  Story,
} from "../src/lib/types";

assert.equal(FOLLOWUP_LOOKBACK_DAYS, 120);
assert.equal(SAME_STORY_LOOKBACK_DAYS, 21);

const CADILLAC_JUNCTION_PRIOR = {
  title:
    "Council on Monday may vote on $14.5M tax reimbursement for housing development",
  dek: "Cadillac City Council holds a public hearing Monday on a $14.5M Brownfield tax reimbursement plan for Allen Edwin Homes' proposed 75 single-family homes at Cadillac Junction, including 57 for-sale homes and 16 income-restricted rentals.",
  url: "https://www.cadillacnews.com/news/housing-junction-2026-12-03",
};

const CADILLAC_JUNCTION_FOLLOW = {
  title: "Cadillac Junction tax capture",
  dek: "City tax-capture plan for the housing project advances.",
  url: "https://www.cadillacnews.com/news/junction-tax-capture-2026-12-09",
};

const WESTERN_CONCRETE_PRIOR = {
  title: "Plan in works to build solar farm at old Western Concrete property",
  dek: "Cadillac's Brownfield Redevelopment Authority voted to apply for up to $10 million to build a solar farm on the former Western Concrete site at 509 Fifth St.",
  url: "https://www.cadillacnews.com/news/western-concrete-solar-2026-10-01",
};

const AVON_SOLAR_FOLLOW = {
  title:
    "Cadillac backs Avon's $2M grant bid for solar energy site at former industrial site",
  dek: "City leaders backed Avon's bid for a $2 million state grant toward a solar array at the former Western Concrete industrial site on Fifth Street.",
  url: "https://upnorthlive.com/news/avon-solar-grant-2026-12-10",
};

const COLOCATE_PRIOR = {
  title: "Do GT County, City of TC Need to Co-Locate?",
  dek: "Grand Traverse County and Traverse City have shared the Governmental Center on Boardman Avenue since the 1970s. County commissioners Wednesday and city commissioners next Monday take up a Plante Moran Realpoint facility study that notes co-location is the exception, not the norm nationally.",
  url: "https://www.traverseticker.com/news/gt-county-co-locate-2026-12-08",
};

const COLOCATE_FOLLOW = {
  title: "Grand Traverse County: Renovate, rebuild or relocate?",
  dek: "A Plante Moran facility study puts renovate, rebuild, or relocate options before county and city leaders for the Governmental Center.",
  url: "https://www.record-eagle.com/news/gt-county-facility-2026-12-10",
};

const BENZIE_TAX_BILLS = {
  title: "About 800 Benzie County tax bills sent to wrong property owners",
  dek: "Roughly 800 Benzie County tax bills went out to the wrong property owners.",
  url: "https://www.recordpatriot.com/news/benzie-tax-bills-2026-12-10",
};

const BENZIE_MILLAGE = {
  title: "Benzie County millage proposal heads to August ballot",
  dek: "Commissioners advanced a road millage proposal that would ask Benzie County voters for a new levy in August.",
  url: "https://www.recordpatriot.com/news/benzie-millage-2026-08-12",
};

const TCLP_FIBER = {
  title: "TCLP Ramps Up Fiber Service",
  dek: "Another 1,200 Traverse City Light & Power customers can now get high-speed internet as crews largely finish fiber installation in the Thirlby area on the city's west side.",
  url: "https://www.traverseticker.com/news/tclp-fiber-2026-12-10",
};

const TCLP_RENEWABLES = {
  title: "TCLP Expands Renewable Sources",
  dek: "Traverse City Light & Power is joining the Hart Solar project in Oceana County through the Michigan Public Power Agency, about 7% of its renewable supply.",
  url: "https://www.traverseticker.com/news/tclp-renewables-2026-10-01",
};

// --- Direct entity matcher ---
assert.equal(
  textsLikelyFollowUp(CADILLAC_JUNCTION_FOLLOW, CADILLAC_JUNCTION_PRIOR),
  true,
  "Cadillac Junction tax capture continues Dec 3 housing vote",
);
assert.equal(
  textsLikelyFollowUp(AVON_SOLAR_FOLLOW, WESTERN_CONCRETE_PRIOR),
  true,
  "Avon solar grant continues Western Concrete solar farm",
);
assert.equal(
  textsLikelyFollowUp(COLOCATE_FOLLOW, COLOCATE_PRIOR),
  true,
  "Renovate/rebuild/relocate continues co-locate facility study",
);
assert.equal(
  textsLikelyFollowUp(BENZIE_TAX_BILLS, BENZIE_MILLAGE),
  false,
  "Benzie tax bills ≠ Benzie millage",
);
assert.equal(
  textsLikelyFollowUp(TCLP_FIBER, TCLP_RENEWABLES),
  false,
  "TCLP fiber ≠ TCLP renewables",
);

assert.equal(
  cardMatchKind(CADILLAC_JUNCTION_FOLLOW, CADILLAC_JUNCTION_PRIOR),
  "follow_up",
);
assert.equal(
  cardMatchKind(AVON_SOLAR_FOLLOW, WESTERN_CONCRETE_PRIOR),
  "follow_up",
);
assert.equal(cardMatchKind(COLOCATE_FOLLOW, COLOCATE_PRIOR), "follow_up");
assert.equal(cardMatchKind(BENZIE_TAX_BILLS, BENZIE_MILLAGE), null);
assert.equal(cardMatchKind(TCLP_FIBER, TCLP_RENEWABLES), null);

assert.match(
  formatPastRunFlag({
    date: "2026-12-03",
    kind: "letter",
    match: "follow_up",
    matched_title: CADILLAC_JUNCTION_PRIOR.title,
  }),
  /possible follow-up of Dec 3/,
  "Desk badge uses possible follow-up wording",
);

const letterArchive: EmailEditionSnapshot[] = [
  {
    date: "2026-12-03",
    captured_at: "2026-12-03T12:00:00.000Z",
    lead: null,
    around: [
      {
        ...CADILLAC_JUNCTION_PRIOR,
        sources: ["Cadillac News"],
      },
    ],
    alerts: [],
    tonight: [],
    civic: [],
    sports: [],
  },
  {
    date: "2026-10-01",
    captured_at: "2026-10-01T12:00:00.000Z",
    lead: null,
    around: [
      {
        ...WESTERN_CONCRETE_PRIOR,
        sources: ["Cadillac News"],
      },
      {
        ...TCLP_RENEWABLES,
        sources: ["The Ticker"],
      },
    ],
    alerts: [],
    tonight: [],
    civic: [],
    sports: [],
  },
  {
    date: "2026-12-08",
    captured_at: "2026-12-08T12:00:00.000Z",
    lead: {
      ...COLOCATE_PRIOR,
      sources: ["The Ticker"],
      desk_original: false,
    },
    around: [],
    alerts: [],
    tonight: [],
    civic: [],
    sports: [],
  },
  {
    date: "2026-08-12",
    captured_at: "2026-08-12T12:00:00.000Z",
    lead: null,
    around: [
      {
        ...BENZIE_MILLAGE,
        sources: ["Benzie Record Patriot"],
      },
    ],
    alerts: [],
    tonight: [],
    civic: [],
    sports: [],
  },
];

const at = new Date("2026-12-10T16:00:00.000Z");
const corpus = collectPastBayExclusion(letterArchive, [], at);

assert.ok(
  corpus.followUpCards.some((c) => c.url === WESTERN_CONCRETE_PRIOR.url),
  "Oct 1 Western Concrete is inside 120-day follow-up window on Dec 10",
);
assert.equal(
  wasExcludedByPastBay(CADILLAC_JUNCTION_FOLLOW, corpus),
  true,
  "auto-pick excludes Cadillac Junction follow-up",
);
assert.equal(
  wasExcludedByPastBay(AVON_SOLAR_FOLLOW, corpus),
  true,
  "auto-pick excludes Avon / Western Concrete follow-up",
);
assert.equal(
  wasExcludedByPastBay(COLOCATE_FOLLOW, corpus),
  true,
  "auto-pick excludes co-locate facility follow-up",
);
assert.equal(
  wasExcludedByPastBay(BENZIE_TAX_BILLS, corpus),
  false,
  "auto-pick keeps distinct Benzie tax-bills story",
);
assert.equal(
  wasExcludedByPastBay(TCLP_FIBER, corpus),
  false,
  "auto-pick keeps distinct TCLP fiber story",
);

const deskRuns = findPastEditionAppearances(AVON_SOLAR_FOLLOW, {
  email_editions: letterArchive,
  today: "2026-12-10",
});
assert.ok(
  deskRuns.some(
    (r) =>
      r.date === "2026-10-01" &&
      r.match === "follow_up" &&
      r.matched_title?.includes("Western Concrete"),
  ),
  "Desk flags Avon solar as follow-up of Oct 1 Western Concrete",
);
assert.match(
  formatPastRunFlag(deskRuns.find((r) => r.date === "2026-10-01")!),
  /possible follow-up of Oct 1/,
);

const sources: Source[] = [
  {
    id: "src_cadillac",
    name: "Cadillac News",
    beat_id: "beat_news",
    homepage: "https://www.cadillacnews.com",
    feed_url: null,
    pull_method: "rss",
    enabled: true,
    notes: "",
  },
  {
    id: "src_unl",
    name: "UpNorthLive",
    beat_id: "beat_news",
    homepage: "https://upnorthlive.com",
    feed_url: null,
    pull_method: "rss",
    enabled: true,
    notes: "",
  },
  {
    id: "src_re",
    name: "Record-Eagle",
    beat_id: "beat_news",
    homepage: "https://www.record-eagle.com",
    feed_url: null,
    pull_method: "rss",
    enabled: true,
    notes: "",
  },
  {
    id: "src_ticker",
    name: "The Ticker",
    beat_id: "beat_news",
    homepage: "https://www.traverseticker.com",
    feed_url: null,
    pull_method: "rss",
    enabled: true,
    notes: "",
  },
  {
    id: "src_benzie",
    name: "Benzie Record Patriot",
    beat_id: "beat_news",
    homepage: "https://www.recordpatriot.com",
    feed_url: null,
    pull_method: "rss",
    enabled: true,
    notes: "",
  },
  {
    id: "src_ipr",
    name: "Interlochen Public Radio",
    beat_id: "beat_news",
    homepage: "https://www.interlochenpublicradio.org",
    feed_url: null,
    pull_method: "rss",
    enabled: true,
    notes: "",
  },
];

function story(
  partial: Partial<Story> &
    Pick<Story, "id" | "title" | "url" | "source_id" | "dek">,
): Story {
  return {
    published_at: partial.published_at ?? "2026-12-10T10:00:00.000Z",
    is_original: false,
    byline: null,
    slug: null,
    image_url: null,
    body: null,
    ...partial,
  };
}

const followStories = [
  story({
    id: "junction",
    ...CADILLAC_JUNCTION_FOLLOW,
    source_id: "src_cadillac",
    published_at: "2026-12-09T10:00:00.000Z",
  }),
  story({
    id: "avon",
    ...AVON_SOLAR_FOLLOW,
    source_id: "src_unl",
  }),
  story({
    id: "facility",
    ...COLOCATE_FOLLOW,
    source_id: "src_re",
  }),
  story({
    id: "benzie_bills",
    ...BENZIE_TAX_BILLS,
    source_id: "src_benzie",
  }),
  story({
    id: "tclp_fiber",
    ...TCLP_FIBER,
    source_id: "src_ticker",
  }),
  story({
    id: "fresh_1",
    title: "County road millage draft heads to November ballot",
    dek: "IPR.",
    url: "https://www.interlochenpublicradio.org/2026/12/10/millage/",
    source_id: "src_ipr",
    published_at: "2026-12-10T09:00:00.000Z",
  }),
  story({
    id: "fresh_2",
    title: "West Bay ferry schedule expands for winter",
    dek: "Ferry.",
    url: "https://upnorthlive.com/news/ferry-winter-2026-12-10",
    source_id: "src_unl",
    published_at: "2026-12-10T08:30:00.000Z",
  }),
  story({
    id: "fresh_3",
    title: "Acme Township park grant clears committee",
    dek: "Parks.",
    url: "https://www.traverseticker.com/news/acme-park-grant-2026-12-10/",
    source_id: "src_ticker",
    published_at: "2026-12-10T08:00:00.000Z",
  }),
  story({
    id: "fresh_4",
    title: "Leelanau Trail resurfacing starts Monday",
    dek: "Trail.",
    url: "https://www.record-eagle.com/2026/12/10/leelanau-trail",
    source_id: "src_re",
    published_at: "2026-12-10T07:30:00.000Z",
  }),
  story({
    id: "fresh_5",
    title: "Boardman River bridge deck repairs start Monday",
    dek: "Bridge.",
    url: "https://www.interlochenpublicradio.org/2026/12/10/bridge-deck/",
    source_id: "src_ipr",
    published_at: "2026-12-10T07:00:00.000Z",
  }),
  story({
    id: "fresh_6",
    title: "Downtown parking study finds evening gaps",
    dek: "Parking.",
    url: "https://www.cadillacnews.com/2026/12/10/parking-study",
    source_id: "src_cadillac",
    published_at: "2026-12-10T06:30:00.000Z",
  }),
];

const data = {
  beats: [],
  sources,
  stories: followStories,
  events: [],
  athletics: [],
  schools: [],
  subscribers: [],
  unsubscribed: [],
  tips: [],
  event_tips: [],
  last_pull_at: null,
  editions: [],
  email_editions: letterArchive,
  drafts: [],
} as unknown as AppData;

const letter = buildEmailEditionSnapshot(data, at);
const banned = new Set([
  CADILLAC_JUNCTION_FOLLOW.url,
  AVON_SOLAR_FOLLOW.url,
  COLOCATE_FOLLOW.url,
]);
assert.ok(
  letter.around.every((c) => !banned.has(c.url)),
  "letter auto mix drops the three follow-up misses",
);
assert.ok(
  letter.around.some((c) => c.url === BENZIE_TAX_BILLS.url) ||
    letter.around.some((c) => c.url === TCLP_FIBER.url) ||
    letter.around.some((c) => c.url.includes("millage")),
  "letter auto mix still fills with distinct never-run cards",
);
assert.ok(
  !letter.around.some((c) => c.url === BENZIE_TAX_BILLS.url) ||
    !banned.has(BENZIE_TAX_BILLS.url),
  "Benzie tax bills is eligible",
);

// Title-only rewrite window still 21 days: Oct 1 Western Concrete title alone
// should not exclude a loosely related Dec 10 head without entity overlap.
assert.equal(
  wasExcludedByPastBay(
    {
      title: "Cadillac holiday lights parade draws record crowd",
      dek: "Downtown parade returned Saturday night.",
      url: "https://www.cadillacnews.com/news/parade-2026-12-10",
    },
    corpus,
  ),
  false,
  "unrelated Cadillac story is not excluded by Oct 1 solar card",
);

console.log("test-same-story-followup: ok");
