/**
 * Archive pages must not link to unpublished / killed originals.
 * Run: npx tsx scripts/test-archive-dead-story-links.ts
 */
import assert from "node:assert/strict";
import {
  isLinkableOriginalHref,
  isLinkableOriginalSlug,
  KILLED_ORIGINAL_SLUGS,
  storySlugFromHref,
} from "../src/lib/data/scrub";

const DEAD_ARCHIVE_SLUGS = [
  "center-road-seeburger",
  "boardman-advisory-lifted-except-near-logan-s-landing",
  "f-16-training-jet-crashes-near-grawn-hydrazine-drives-mile-wide-evacuation",
  "fishpass-pedestrian-bridge-lowered-into-place-over-boardman-river",
  "garfield-township-freezes-data-centers-for-a-year",
  "peninsula-drive-speed-tables",
] as const;

function main() {
  assert.ok(
    KILLED_ORIGINAL_SLUGS.has("center-road-seeburger"),
    "center-road-seeburger stays in KILLED_ORIGINAL_SLUGS",
  );

  assert.equal(
    storySlugFromHref("/story/peninsula-drive-speed-tables"),
    "peninsula-drive-speed-tables",
  );
  assert.equal(
    storySlugFromHref(
      "https://traverse.news/story/garfield-township-freezes-data-centers-for-a-year?utm=1",
    ),
    "garfield-township-freezes-data-centers-for-a-year",
  );
  assert.equal(
    storySlugFromHref("https://www.9and10news.com/local/example/"),
    null,
  );
  assert.equal(storySlugFromHref("/email/unsubscribe"), null);

  const published = {
    "south-airport-westbound-reopens": { slug: "south-airport-westbound-reopens" },
    "other-live-original": { slug: "other-live-original" },
  };

  assert.equal(
    isLinkableOriginalSlug("south-airport-westbound-reopens", published),
    true,
  );
  assert.equal(
    isLinkableOriginalSlug("center-road-seeburger", published),
    false,
  );

  for (const slug of DEAD_ARCHIVE_SLUGS) {
    assert.equal(
      isLinkableOriginalSlug(slug, published),
      false,
      `${slug} must not link when absent from published index`,
    );
    assert.equal(
      isLinkableOriginalHref(`/story/${slug}`, published),
      false,
    );
    assert.equal(
      isLinkableOriginalHref(`https://traverse.news/story/${slug}`, published),
      false,
    );
  }

  // External wire URLs stay linkable even when the originals map is passed.
  assert.equal(
    isLinkableOriginalHref(
      "https://www.traverseticker.com/news/example/",
      published,
    ),
    true,
  );

  // Live original stays linkable.
  assert.equal(
    isLinkableOriginalHref(
      "/story/south-airport-westbound-reopens",
      published,
    ),
    true,
  );

  console.log("ok — archive dead story link helpers");
}

main();
