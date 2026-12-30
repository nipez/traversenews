/**
 * Unlocked edition Around uses the homepage mixer; killed/banned originals
 * cannot lead; date-only events stay off the edition rail.
 *
 *   npx tsx scripts/test-edition-home-mixer.ts
 */
import assert from "node:assert/strict";
import { buildEditionSnapshot } from "../src/lib/editions";
import { HOME_AROUND_TARGET_MAX } from "../src/lib/email-editions";
import { buildHomeSnapshot } from "../src/lib/public-snapshots";
import type { AppData, EventItem, Source, Story } from "../src/lib/types";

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

function story(input: {
  id: string;
  title: string;
  url: string;
  source_id: string;
  published_at: string;
  dek?: string;
  is_original?: boolean;
  slug?: string | null;
}): Story {
  return {
    id: input.id,
    title: input.title,
    dek: input.dek ?? "",
    url: input.url,
    source_id: input.source_id,
    published_at: input.published_at,
    byline: input.is_original ? "By traverse.news" : null,
    is_original: Boolean(input.is_original),
    slug: input.slug ?? null,
    image_url: null,
    body: null,
  };
}

const sources: Source[] = [
  src("src_ipr", "IPR News", "https://www.interlochenpublicradio.org"),
  src("src_re", "Record-Eagle", "https://www.record-eagle.com"),
  src("src_ticker", "The Ticker", "https://www.traverseticker.com"),
  src("src_910", "9&10 News", "https://www.9and10news.com"),
  src("src_original", "traverse.news", "https://traverse.news"),
];

const at = new Date("2026-09-12T15:00:00.000Z");

const stories: Story[] = [
  story({
    id: "killed",
    title: "Central soccer player killed on Center Road near Mapleton Lane",
    url: "https://traverse.news/story/center-road-seeburger",
    source_id: "src_original",
    published_at: "2026-09-12T12:00:00.000Z",
    is_original: true,
    slug: "center-road-seeburger",
  }),
  story({
    id: "live_original",
    title: "Staff original on shoreline access",
    url: "https://traverse.news/story/staff-shoreline",
    source_id: "src_original",
    published_at: "2026-09-11T12:00:00.000Z",
    is_original: true,
    slug: "staff-shoreline",
  }),
  story({
    id: "hard_1",
    title: "Garfield Township puts a 1-year ban on data centers",
    url: "https://www.interlochenpublicradio.org/2026/09/12/garfield-ban/",
    source_id: "src_ipr",
    published_at: "2026-09-12T11:00:00.000Z",
  }),
  story({
    id: "hard_2",
    title: "FEMA flood aid deadlines approach for April flooding victims",
    url: "https://www.interlochenpublicradio.org/2026/09/12/fema-aid/",
    source_id: "src_ipr",
    published_at: "2026-09-12T10:30:00.000Z",
  }),
  story({
    id: "hard_3",
    title: "Grand Traverse treasurer under oath on midyear shortfall",
    url: "https://www.record-eagle.com/treasurer-oath",
    source_id: "src_re",
    published_at: "2026-09-12T10:00:00.000Z",
  }),
  story({
    id: "hard_4",
    title: "City considers downtown parking rate changes this fall",
    url: "https://www.traverseticker.com/news/parking-rate-changes/",
    source_id: "src_ticker",
    published_at: "2026-09-12T09:30:00.000Z",
  }),
  story({
    id: "hard_5",
    title: "County board reviews midyear budget amendments Tuesday",
    url: "https://www.record-eagle.com/county-budget-amendments",
    source_id: "src_re",
    published_at: "2026-09-12T09:00:00.000Z",
  }),
  story({
    id: "hard_6",
    title: "Housing advocates want to hear from Leelanau workers",
    url: "https://www.interlochenpublicradio.org/2026/09/12/leelanau-housing/",
    source_id: "src_ipr",
    published_at: "2026-09-12T08:30:00.000Z",
  }),
  story({
    id: "hard_7",
    title: "City zoning board weighs housing ordinance changes Monday",
    url: "https://www.traverseticker.com/news/zoning-housing-ordinance/",
    source_id: "src_ticker",
    published_at: "2026-09-12T08:00:00.000Z",
  }),
  story({
    id: "hard_8",
    title: "Commission takes up short-term rental cap language",
    url: "https://www.traverseticker.com/news/str-cap/",
    source_id: "src_ticker",
    published_at: "2026-09-12T07:30:00.000Z",
  }),
  story({
    id: "crime",
    title: "Fatal crash closes M-72 near Acme Friday night",
    url: "https://www.9and10news.com/2026/09/12/m72-fatal/",
    source_id: "src_910",
    published_at: "2026-09-12T07:00:00.000Z",
  }),
  story({
    id: "fire",
    title: "House fire on Peninsula Drive under investigation",
    url: "https://www.9and10news.com/2026/09/12/peninsula-fire/",
    source_id: "src_910",
    published_at: "2026-09-12T06:30:00.000Z",
  }),
];

const events: EventItem[] = [
  {
    id: "timed",
    title: "Harbor concert",
    starts_at: "2026-09-12T23:00:00.000Z",
    place: "Open Space",
    url: "https://example.com/concert",
    source_id: "src_ticker",
  },
  {
    id: "date_only",
    title: "Library book sale all day",
    starts_at: "2026-09-13T04:00:00.000Z",
    place: "Library",
    url: "https://example.com/sale",
    source_id: "src_ticker",
    time_unknown: true,
  },
];

const data = {
  stories,
  sources,
  events,
  athletics: [],
  editions: [],
  email_editions: [],
  shows: [],
  schools: [],
  subscribers: [],
} as unknown as AppData;

const edition = buildEditionSnapshot(data, at);
const home = buildHomeSnapshot(data, at);

assert.equal(edition.lead?.slug, "staff-shoreline");
assert.equal(home.lead?.slug, "staff-shoreline");
assert.notEqual(edition.lead?.slug, "center-road-seeburger");

assert.deepEqual(
  edition.around.map((c) => c.url),
  home.around.map((c) => c.url),
  "unlocked edition Around URLs match homepage",
);
assert.ok(edition.around.length <= HOME_AROUND_TARGET_MAX);
assert.ok(
  !edition.around.some((c) => /fatal crash|house fire/i.test(c.title)),
  "edition auto bay excludes crime/fire like homepage",
);
assert.ok(
  edition.events.some((e) => e.title === "Harbor concert"),
  "timed event stays on edition rail",
);
assert.ok(
  !edition.events.some((e) => e.title === "Library book sale all day"),
  "date-only event stays off edition rail (timedOnly)",
);
assert.ok(
  !home.weekendEvents.some((e) => e.title === "Library book sale all day"),
);

console.log("test-edition-home-mixer: ok");
