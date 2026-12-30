/**
 * Regression: letter-seeded Around cards with empty published_at must not
 * 500 the homepage (formatBayDay RangeError). Production KV public:home:v1
 * after PR #147 Desk letter rematch had 4 letter_* cards with published_at "".
 *
 *   npm run test:home-bay-published-at
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { formatBayDay } from "../src/lib/dates";
import {
  buildHomeSnapshot,
  healHomeAroundPublishedAt,
  type PublicHomeSnapshot,
} from "../src/lib/public-snapshots";
import type {
  AppData,
  EmailEditionSnapshot,
  EmailStoryCard,
  Source,
  Story,
} from "../src/lib/types";

assert.equal(formatBayDay(""), "");
assert.equal(formatBayDay("   "), "");
assert.equal(formatBayDay("not-a-date"), "");
assert.equal(
  formatBayDay("2026-12-30T14:46:28.214Z"),
  "Wed",
  "valid ISO still formats weekday",
);

const fixturePath = join(
  process.cwd(),
  "scripts/fixtures/home-kv-empty-published-at.json",
);
const productionSnap = JSON.parse(
  readFileSync(fixturePath, "utf8"),
) as PublicHomeSnapshot;

assert.ok(
  productionSnap.around.some((c) => c.published_at === ""),
  "fixture must include empty published_at letter seeds",
);

// Rendering path: formatBayDay must not throw on every card.
for (const card of productionSnap.around) {
  assert.doesNotThrow(() => formatBayDay(card.published_at));
}

const healed = healHomeAroundPublishedAt(productionSnap);
assert.ok(
  healed.around.every((c) => c.published_at && !Number.isNaN(Date.parse(c.published_at))),
  "heal fills every empty published_at",
);
assert.ok(
  healed.around.some(
    (c) =>
      c.id.startsWith("letter_") &&
      c.published_at === productionSnap.captured_at,
  ),
  "letter seeds without a date get captured_at",
);
for (const card of healed.around) {
  assert.doesNotThrow(() => formatBayDay(card.published_at));
  assert.ok(formatBayDay(card.published_at), "healed cards render a day label");
}

// New snapshots must never write empty published_at for letter-only seeds.
const saturday = new Date("2026-09-12T15:00:00.000Z");
const sources: Source[] = [
  {
    id: "src_ipr",
    name: "IPR News",
    beat_id: "beat_news",
    homepage: "https://www.interlochenpublicradio.org",
    feed_url: null,
    pull_method: "rss",
    enabled: true,
    notes: "",
  },
];
const stories: Story[] = [
  {
    id: "hard_garfield",
    title: "Garfield Township puts a 1-year ban on data centers",
    dek: "",
    url: "https://www.interlochenpublicradio.org/2026/09/12/garfield-ban/",
    source_id: "src_ipr",
    published_at: "2026-09-12T14:00:00.000Z",
    byline: null,
    is_original: false,
    slug: null,
    image_url: null,
    body: null,
  },
];
const letterOnly: EmailStoryCard = {
  title: "Manton mayor resigns: not a politician",
  dek: "Special budget meeting.",
  url: "https://www.cadillacnews.com/news/manton-mayor-resigns/article_abc.html",
  sources: ["Cadillac News"],
};
const letter: EmailEditionSnapshot = {
  date: "2026-09-12",
  captured_at: saturday.toISOString(),
  lead: letterOnly,
  around: [letterOnly],
  alerts: [],
  tonight: [],
  civic: [],
  sports: [],
  lead_locked: true,
  around_locked: true,
};
const data = {
  stories,
  sources,
  events: [],
  editions: [],
  email_editions: [letter],
} as unknown as AppData;

const home = buildHomeSnapshot(data, saturday);
assert.ok(home.around.length >= 1, "letter seeds appear on homepage");
assert.ok(
  home.around.every((c) => validIso(c.published_at)),
  `no empty published_at in new snapshot: ${home.around
    .map((c) => JSON.stringify(c.published_at))
    .join(",")}`,
);
assert.ok(
  home.around.some(
    (c) =>
      /manton/i.test(c.title) && c.published_at === saturday.toISOString(),
  ),
  "letter-only seed falls back to snapshot capture time",
);

function validIso(iso: string): boolean {
  return Boolean(iso?.trim()) && !Number.isNaN(Date.parse(iso));
}

console.log("test-home-bay-published-at: ok");
console.log(
  `  production empty→healed: ${productionSnap.around.filter((c) => !c.published_at).length} cards`,
);
console.log(`  new snapshot around=${home.around.length}`);
