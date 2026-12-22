/**
 * Morning letter must invite a forward/share of the dated web edition.
 *
 *   npx tsx scripts/test-letter-forward-prompt.ts
 */
import assert from "node:assert/strict";
import { buildMorningLetter } from "../src/lib/email-letter";
import type { EmailEditionSnapshot } from "../src/lib/types";

const letter: EmailEditionSnapshot = {
  date: "2026-12-17",
  captured_at: "2026-12-17T13:00:00.000Z",
  weather_line: "Clear, 22°",
  lead: {
    title: "Council hears rental caps",
    dek: "New rules take effect Friday.",
    url: "https://traverse.news/story/example",
    sources: ["traverse.news"],
    desk_original: true,
  },
  around: [],
  alerts: [],
  tonight: [],
  civic: [],
  sports: [],
};

const built = buildMorningLetter(letter, {
  unsubscribeEmail: "reader@example.com",
});

assert.match(
  built.html,
  /Know someone in Traverse City who hates checking six sites every morning/i,
  "html forward prompt",
);
assert.match(
  built.html,
  /Forward this email/i,
  "html forward verb",
);
assert.match(
  built.html,
  /subscribe free at/i,
  "html free subscribe invite",
);
assert.match(
  built.html,
  /Read or share today(?:'|’|&rsquo;)s edition on the web/i,
  "html web-edition share line",
);
assert.match(
  built.html,
  /href="https?:\/\/[^"]+\/email\/2026-12-17"/,
  "html dated web-edition href",
);
assert.match(
  built.html,
  /email\/unsubscribe\?email=reader%40example\.com/,
  "personalized unsubscribe preserved",
);
assert.match(
  built.text,
  /Know someone in Traverse City who hates checking six sites every morning/i,
  "text forward prompt",
);
assert.match(
  built.text,
  /Read or share today's edition on the web: https?:\/\/[^\s]+\/email\/2026-12-17/,
  "text archive url",
);

console.log("ok — letter forward/share prompt present in html + text");
