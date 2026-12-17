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
  /Forward this to a neighbor in Traverse City/i,
  "html forward prompt",
);
assert.match(
  built.html,
  /traverse\.news\/email\/2026-12-17/,
  "html archive link in forward prompt",
);
assert.match(
  built.html,
  /New here\? Join at/,
  "html signup invite",
);
assert.match(
  built.text,
  /Forward this to a neighbor in Traverse City/i,
  "text forward prompt",
);
assert.match(
  built.text,
  /https?:\/\/[^\s]+\/email\/2026-12-17/,
  "text archive url",
);

console.log("ok — letter forward/share prompt present in html + text");
