/**
 * Email archive QC: sent-status labeling, desk_original badge, H1/meta helpers,
 * public web letter hides Unsubscribe.
 *
 *   npx tsx scripts/test-email-archive-qc.tsx
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { MorningLetter } from "../src/components/MorningLetter";
import {
  archiveLetterStatusSuffix,
  editionLeadIsOriginal,
  emailEditionMetaDescription,
  emailEditionPageHeading,
  emailLeadIsDeskOriginal,
  emailLetterWasSent,
  groupArchiveByMonth,
} from "../src/lib/email-archive";
import type { EmailEditionSnapshot } from "../src/lib/types";

const letter: EmailEditionSnapshot = {
  date: "2026-12-15",
  captured_at: "2026-12-15T13:00:00.000Z",
  weather_line: null,
  lead: {
    title: "City commission delays parking vote",
    dek: "The measure returns in January.",
    url: "https://www.traverseticker.com/news/parking-vote/",
    sources: ["The Ticker"],
  },
  around: [
    {
      title: "County board reviews midyear budget",
      dek: "",
      url: "https://www.record-eagle.com/county-budget",
      sources: ["Record-Eagle"],
    },
  ],
  alerts: [],
  tonight: [],
  civic: [],
  sports: [],
};

assert.equal(emailLetterWasSent(null), false);
assert.equal(emailLetterWasSent({ sent_at: "" }), false);
assert.equal(
  emailLetterWasSent({ sent_at: "2026-12-15T13:05:00.000Z" }),
  true,
);
assert.equal(emailLetterWasSent({ sent_at: "", resend_id: "re_123" }), true);
assert.equal(
  emailLetterWasSent({ sent_at: "", sent_count: 2 }),
  true,
);

assert.equal(
  archiveLetterStatusSuffix({ wasSent: false }),
  " · Archive copy (not sent)",
);
assert.equal(archiveLetterStatusSuffix({ wasSent: true }), " · Sent");
assert.match(
  archiveLetterStatusSuffix({
    wasSent: true,
    sentAt: "2026-12-15T13:05:00.000Z",
  }),
  / · Sent \d/,
);
assert.ok(
  !archiveLetterStatusSuffix({
    wasSent: true,
    sentAt: "2026-12-15T13:05:00.000Z",
  }).includes("not sent"),
);

assert.equal(emailLeadIsDeskOriginal(letter.lead), false);
assert.equal(
  emailLeadIsDeskOriginal({ ...letter.lead!, desk_original: true }),
  true,
);
assert.equal(editionLeadIsOriginal({ is_original: false }), false);
assert.equal(editionLeadIsOriginal({ is_original: true }), true);
assert.equal(editionLeadIsOriginal(null), false);

assert.equal(
  emailEditionPageHeading("2026-12-15"),
  "Morning letter · Tuesday, December 15, 2026",
);
assert.equal(
  emailEditionMetaDescription(letter, "fallback"),
  "City commission delays parking vote — The measure returns in January.",
);
assert.equal(emailEditionMetaDescription(null, "fallback"), "fallback");

const grouped = groupArchiveByMonth(
  [
    { date: "2026-12-15" },
    { date: "2026-12-14" },
    { date: "2026-11-30" },
  ],
  new Date("2026-12-15T17:00:00.000Z"),
);
assert.equal(grouped.length, 2);
assert.equal(grouped[0]?.monthKey, "2026-12");
assert.equal(grouped[0]?.current, true);
assert.equal(grouped[1]?.current, false);
assert.equal(grouped[0]?.items.length, 2);

const unsentHtml = renderToStaticMarkup(
  createElement(MorningLetter, {
    letter,
    mode: "archive",
    wasSent: false,
  }),
);
assert.ok(unsentHtml.includes("Archive copy (not sent)"));
assert.ok(unsentHtml.includes("This morning"));
assert.ok(!unsentHtml.includes("Live preview"));
assert.ok(!unsentHtml.includes("Unsubscribe"));
assert.ok(unsentHtml.includes("The Ticker"), "lead shows source attribution");

const sentHtml = renderToStaticMarkup(
  createElement(MorningLetter, {
    letter,
    mode: "archive",
    wasSent: true,
    sentAt: "2026-12-15T13:05:00.000Z",
  }),
);
assert.ok(!sentHtml.includes("Archive copy (not sent)"));
assert.ok(!sentHtml.includes("not sent"));
assert.ok(sentHtml.includes("Sent"));
assert.ok(!sentHtml.includes("Unsubscribe"));
assert.ok(!sentHtml.includes("Live preview"));

const previewHtml = renderToStaticMarkup(
  createElement(MorningLetter, {
    letter,
    mode: "preview",
  }),
);
assert.ok(!previewHtml.includes("Unsubscribe"));
assert.ok(previewHtml.includes("Past mornings"));
assert.ok(previewHtml.includes("The Ticker"));

const datePage = readFileSync(
  join(process.cwd(), "src/app/email/[date]/page.tsx"),
  "utf8",
);
assert.ok(
  datePage.includes("<h1"),
  "/email/[date] must render a visible h1",
);
assert.ok(datePage.includes("emailEditionPageHeading"));
assert.ok(datePage.includes("emailEditionMetaDescription"));
assert.ok(datePage.includes("wasSent"));

const archivePage = readFileSync(
  join(process.cwd(), "src/app/email/archive/page.tsx"),
  "utf8",
);
assert.ok(archivePage.includes("emailLeadIsDeskOriginal"));
assert.ok(!archivePage.includes('edition.lead ? " · lead original"'));

const editionsPage = readFileSync(
  join(process.cwd(), "src/app/editions/page.tsx"),
  "utf8",
);
assert.ok(editionsPage.includes("Past front pages"));
assert.ok(editionsPage.includes("font-display"));
assert.ok(editionsPage.includes("editionLeadIsOriginal"));

const signup = readFileSync(
  join(process.cwd(), "src/components/MorningScanSignup.tsx"),
  "utf8",
);
assert.ok(signup.includes("Read this morning"));
assert.ok(!signup.includes("See yesterday"));

const mailed = readFileSync(
  join(process.cwd(), "src/lib/email-letter.ts"),
  "utf8",
);
assert.ok(
  mailed.includes("Unsubscribe"),
  "mailed letter HTML/text still includes Unsubscribe",
);

console.log("test-email-archive-qc: ok");
