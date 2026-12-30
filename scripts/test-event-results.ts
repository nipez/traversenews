/**
 * Event results hub helpers + thin snapshot.
 * Run: npx tsx scripts/test-event-results.ts
 */
import assert from "node:assert/strict";
import {
  buildEventResultCards,
  buildResultsSnapshotFromOriginalCards,
  buildResultsSnapshotFromStories,
  emptyResultsSnapshot,
  eventResultKey,
  groupEventResultCards,
  isEventResultStory,
  normalizeEventName,
} from "../src/lib/event-results";
import { newsArticleJsonLd } from "../src/lib/json-ld";
import {
  publicMetaDescriptions,
  publicTitleSegments,
} from "../src/lib/page-meta";
import { buildResultsSnapshot } from "../src/lib/public-snapshots";
import { createSeedData } from "../src/lib/data/seed";
import { resetSeedCatalog } from "../src/lib/data/store";
import { resetSiteCache } from "../src/lib/sites";
import { buildSitemapXml } from "../src/lib/sitemap";
import type { Story } from "../src/lib/types";

function setSite(id: string) {
  process.env.SITE_ID = id;
  process.env.NEXT_PUBLIC_SITE_ID = id;
  process.env.NEXT_PUBLIC_SITE_URL = "";
  resetSiteCache();
  resetSeedCatalog();
}

setSite("traverse");

{
  assert.equal(eventResultKey("Iceman Cometh"), "iceman-cometh");
  assert.equal(normalizeEventName("  Iceman  Cometh "), "Iceman Cometh");
  assert.equal(normalizeEventName(""), null);
}

{
  const base: Story = {
    id: "story_1",
    source_id: "src_tn",
    title: "Iceman 2026: local finishers",
    dek: "A short results dek.",
    url: "https://traverse.news/story/iceman-2026",
    published_at: "2026-11-08T15:00:00.000Z",
    is_original: true,
    body: "Results paragraph.",
    image_url: null,
    byline: "traverse.news",
    slug: "iceman-2026",
    section: "Sports",
    source_urls: ["https://example.com/iceman"],
    event_result: true,
    event_name: "Iceman Cometh",
  };

  assert.equal(isEventResultStory(base), true);
  assert.equal(
    isEventResultStory({ ...base, event_result: false }),
    true,
    "Iceman title still counts when Desk tags are missing",
  );
  assert.equal(
    isEventResultStory({
      ...base,
      event_result: false,
      title: "County budget hearing",
    }),
    false,
  );
  assert.equal(isEventResultStory({ ...base, event_name: null }), true);

  const older: Story = {
    ...base,
    id: "story_0",
    slug: "iceman-2025",
    title: "Iceman 2025 wrap",
    url: "https://traverse.news/story/iceman-2025",
    published_at: "2025-11-09T15:00:00.000Z",
  };
  const other: Story = {
    ...base,
    id: "story_2",
    slug: "cherry-festival-2026",
    title: "National Cherry Festival crowds",
    url: "https://traverse.news/story/cherry-festival-2026",
    published_at: "2026-07-10T15:00:00.000Z",
    event_name: "National Cherry Festival",
  };
  const noise: Story = {
    ...base,
    id: "story_x",
    is_original: false,
    slug: "wire",
    event_result: true,
  };

  const cards = buildEventResultCards([noise, older, other, base], {
    origin: "https://traverse.news",
  });
  assert.equal(cards.length, 3);
  assert.equal(cards[0].slug, "iceman-2026");
  const groups = groupEventResultCards(cards);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].event_key, "iceman-cometh");
  assert.equal(groups[0].stories.length, 2);

  const snap = buildResultsSnapshotFromStories([base, other, noise]);
  assert.equal(snap.v, 1);
  assert.equal(snap.stories.length, 2);
  // Bodies must never land in the thin results snapshot.
  assert.ok(!JSON.stringify(snap).includes("Results paragraph"));
}

{
  // Cold /results heal path: build from thin originals cards only.
  const fromOriginals = buildResultsSnapshotFromOriginalCards([
    {
      slug: "iceman-2026",
      title: "Iceman 2026: local finishers",
      dek: "A short results dek.",
      url: "https://traverse.news/story/iceman-2026",
      published_at: "2026-11-08T15:00:00.000Z",
      event_result: true,
      event_name: "Iceman Cometh",
    },
    {
      slug: "plain-original",
      title: "Not a results story",
      dek: "Skip me.",
      url: "https://traverse.news/story/plain-original",
      published_at: "2026-11-01T15:00:00.000Z",
    },
    {
      slug: "missing-name",
      title: "Flagged without name",
      dek: "Skip.",
      url: "https://traverse.news/story/missing-name",
      published_at: "2026-11-02T15:00:00.000Z",
      event_result: true,
      event_name: null,
    },
    {
      slug: "olshove-wins-iceman-cometh-2026",
      title: "Traverse City's Kyan Olshove wins 37th Iceman Cometh by one second",
      dek: "Olshove posted 1:32:57.",
      url: "https://traverse.news/story/olshove-wins-iceman-cometh-2026",
      published_at: "2026-11-09T12:56:45.775Z",
    },
  ]);
  assert.equal(fromOriginals.stories.length, 2);
  assert.equal(fromOriginals.groups[0]?.event_name, "Iceman Cometh");
  assert.ok(!JSON.stringify(fromOriginals).includes("Skip me"));

  const empty = emptyResultsSnapshot(new Date("2026-12-16T00:00:00.000Z"));
  assert.equal(empty.v, 1);
  assert.equal(empty.stories.length, 0);
  assert.equal(empty.groups.length, 0);
  assert.equal(empty.captured_at, "2026-12-16T00:00:00.000Z");
}

{
  const t = publicTitleSegments();
  assert.equal(t.results, "Event results · Traverse City");
  assert.match(publicMetaDescriptions().results, /results/i);
}

{
  const data = createSeedData();
  data.stories.push({
    id: "story_iceman_test",
    source_id: "src_tn",
    title: "Iceman Cometh results",
    dek: "Finishers from the bay.",
    url: "https://traverse.news/story/iceman-cometh-results",
    published_at: "2026-11-08T12:00:00.000Z",
    is_original: true,
    body: "Body stays off the hub snapshot.",
    image_url: null,
    byline: "traverse.news",
    slug: "iceman-cometh-results",
    section: "Sports",
    source_urls: ["https://example.com/source"],
    event_result: true,
    event_name: "Iceman Cometh",
  });
  const snap = buildResultsSnapshot(data);
  assert.equal(snap.groups.length, 1);
  assert.equal(snap.groups[0].event_name, "Iceman Cometh");

  const article = newsArticleJsonLd({
    id: "story_iceman_test",
    slug: "iceman-cometh-results",
    title: "Iceman Cometh results",
    dek: "Finishers from the bay.",
    body: "Body.",
    url: "https://traverse.news/story/iceman-cometh-results",
    published_at: "2026-11-08T12:00:00.000Z",
    byline: "traverse.news",
    image_url: null,
    image_credit: null,
    image_caption: null,
    source_urls: [],
    section: "Sports",
    event_result: true,
    event_name: "Iceman Cometh",
  });
  assert.equal(article["@type"], "NewsArticle");
  assert.equal(article.headline, "Iceman Cometh results");
}

{
  const xml = buildSitemapXml({ stories: [] });
  assert.match(xml, /\/results</);
}

console.log("test-event-results: ok");
