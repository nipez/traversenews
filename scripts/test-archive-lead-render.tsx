/**
 * Confirm LeadStory / MorningLetter emit no <a> for dead original slugs.
 * Run: npx tsx scripts/test-archive-lead-render.tsx
 */
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { LeadStory } from "../src/components/LeadStory";
import { MorningLetter } from "../src/components/MorningLetter";
import type { EmailEditionSnapshot } from "../src/lib/types";

const DEAD = "peninsula-drive-speed-tables";
const LIVE = "south-airport-westbound-reopens";

const published = {
  [LIVE]: { slug: LIVE },
};

function main() {
  const deadLeadHtml = renderToStaticMarkup(
    createElement(LeadStory, {
      lead: {
        title: "Peninsula Drive speed tables",
        dek: "Archive lead.",
        url: `https://traverse.news/story/${DEAD}`,
        published_at: "2026-08-20T12:00:00.000Z",
        is_original: true,
        byline: null,
        slug: DEAD,
      },
      linkable: false,
    }),
  );
  assert.ok(deadLeadHtml.includes("Peninsula Drive speed tables"));
  assert.ok(
    !deadLeadHtml.includes(`href="/story/${DEAD}"`),
    "dead LeadStory must not link",
  );
  assert.ok(!deadLeadHtml.includes("<a "), "dead LeadStory has no anchors");

  const liveLeadHtml = renderToStaticMarkup(
    createElement(LeadStory, {
      lead: {
        title: "South Airport reopens",
        dek: "Live.",
        url: `https://traverse.news/story/${LIVE}`,
        published_at: "2026-09-01T12:00:00.000Z",
        is_original: true,
        byline: null,
        slug: LIVE,
      },
      linkable: true,
    }),
  );
  assert.ok(liveLeadHtml.includes(`href="/story/${LIVE}"`));

  const letter: EmailEditionSnapshot = {
    date: "2026-08-20",
    captured_at: "2026-08-20T12:00:00.000Z",
    weather_line: null,
    lead: {
      title: "Dead original lead",
      dek: "",
      url: `https://traverse.news/story/${DEAD}`,
      sources: ["traverse.news"],
      desk_original: true,
    },
    around: [
      {
        title: "Also dead original",
        dek: "",
        url: `https://traverse.news/story/center-road-seeburger`,
        sources: ["traverse.news"],
        desk_original: true,
      },
      {
        title: "Wire story",
        dek: "",
        url: "https://www.9and10news.com/local/example/",
        sources: ["9&10 News"],
      },
    ],
    alerts: [],
    tonight: [],
    civic: [],
    sports: [],
  };

  const letterHtml = renderToStaticMarkup(
    createElement(MorningLetter, {
      letter,
      mode: "archive",
      publishedOriginalBySlug: published,
    }),
  );
  assert.ok(letterHtml.includes("Dead original lead"));
  assert.ok(
    !letterHtml.includes(`href="https://traverse.news/story/${DEAD}"`),
    "archive letter must not link dead lead",
  );
  assert.ok(
    !letterHtml.includes('href="https://traverse.news/story/center-road-seeburger"'),
    "archive letter must not link dead around original",
  );
  assert.ok(
    letterHtml.includes('href="https://www.9and10news.com/local/example/"'),
    "wire around stays linked",
  );
  assert.ok(
    !letterHtml.includes("Unsubscribe"),
    "public archive letter must not show Unsubscribe",
  );
  assert.ok(
    !letterHtml.includes('href="/email/unsubscribe"'),
    "public archive letter must not link unsubscribe",
  );
  assert.ok(
    letterHtml.includes("Archive copy (not sent)"),
    "unsent archive letter keeps the unsent label",
  );
  assert.ok(
    letterHtml.includes("This morning"),
    "archive letter links this morning’s letter",
  );
  assert.ok(
    !letterHtml.includes("Live preview"),
    "archive letter must not say Live preview",
  );
  assert.ok(
    letterHtml.includes("Know someone in Traverse City who hates checking six sites"),
    "archive letter includes forward/share prompt",
  );
  assert.ok(
    letterHtml.includes('href="/email/2026-08-20"'),
    "archive letter links dated web edition",
  );

  console.log("ok — archive lead/letter render delinks dead originals");
}

main();
