/**
 * Worker morning-letter auto-preview gating.
 *
 * Covers Detroit wall-clock window (8:00–9:00), lock requirement, and why the
 * old UTC-only `0 12 * * 1-6` fired at 7:00am EST.
 *
 *   npm run test:letter-auto-preview
 */
import assert from "node:assert/strict";
import {
  LETTER_AUTO_PREVIEW_CRON,
  decideAutoPreview,
  detroitMinutesSinceMidnight,
  isDetroitAutoPreviewWindow,
  isEmailEditionLockedForAutoPreview,
  isLetterAutoPreviewCron,
} from "../src/lib/email-letter-auto-preview";
import type { EmailEditionSnapshot, EmailStoryCard } from "../src/lib/types";

const lead: EmailStoryCard = {
  title: "Locked lead",
  dek: "Dek",
  url: "https://traverse.news/story/lead",
  sources: ["Traverse News"],
  desk_original: true,
};

const aroundCard: EmailStoryCard = {
  title: "Around one",
  dek: "Dek",
  url: "https://example.com/a",
  sources: ["Record-Eagle"],
};

function edition(
  partial: Partial<EmailEditionSnapshot> = {},
): EmailEditionSnapshot {
  return {
    date: "2026-12-10",
    captured_at: "2026-12-10T12:00:00.000Z",
    lead: null,
    around: [],
    alerts: [],
    tonight: [],
    civic: [],
    sports: [],
    ...partial,
  };
}

// --- Cron identity ---
assert.equal(LETTER_AUTO_PREVIEW_CRON, "*/15 12-14 * * 1-6");
assert.equal(isLetterAutoPreviewCron(LETTER_AUTO_PREVIEW_CRON), true);
assert.equal(isLetterAutoPreviewCron("0 12 * * 1-6"), false);

// --- EST early-fire diagnosis (the bug Nick saw) ---
// Old cron 12:00 UTC = 7:00am EST America/Detroit in December.
{
  const estSeven = new Date("2026-12-10T12:00:00.000Z");
  assert.equal(detroitMinutesSinceMidnight(estSeven), 7 * 60);
  assert.equal(
    isDetroitAutoPreviewWindow(estSeven),
    false,
    "12:00 UTC in EST is 7:00am Detroit — outside auto-preview window",
  );

  const estEight = new Date("2026-12-10T13:00:00.000Z");
  assert.equal(detroitMinutesSinceMidnight(estEight), 8 * 60);
  assert.equal(isDetroitAutoPreviewWindow(estEight), true);

  const estNine = new Date("2026-12-10T14:00:00.000Z");
  assert.equal(detroitMinutesSinceMidnight(estNine), 9 * 60);
  assert.equal(isDetroitAutoPreviewWindow(estNine), true);

  const estNineFifteen = new Date("2026-12-10T14:15:00.000Z");
  assert.equal(
    isDetroitAutoPreviewWindow(estNineFifteen),
    false,
    "after 9:00am Detroit cutoff",
  );
}

// --- EDT: 12:00 UTC is 8:00am (correct old tick in summer) ---
{
  const edtEight = new Date("2026-07-15T12:00:00.000Z");
  assert.equal(detroitMinutesSinceMidnight(edtEight), 8 * 60);
  assert.equal(isDetroitAutoPreviewWindow(edtEight), true);

  const edtNine = new Date("2026-07-15T13:00:00.000Z");
  assert.equal(detroitMinutesSinceMidnight(edtNine), 9 * 60);
  assert.equal(isDetroitAutoPreviewWindow(edtNine), true);

  const edtSeven = new Date("2026-07-15T11:00:00.000Z");
  assert.equal(
    isDetroitAutoPreviewWindow(edtSeven),
    false,
    "7:00am EDT is before the window",
  );
}

// --- Lock requirement ---
assert.equal(isEmailEditionLockedForAutoPreview(null), false);
assert.equal(isEmailEditionLockedForAutoPreview(edition()), false);
assert.equal(
  isEmailEditionLockedForAutoPreview(
    edition({ lead, lead_locked: true, around: [aroundCard] }),
  ),
  false,
  "lead alone is not enough",
);
assert.equal(
  isEmailEditionLockedForAutoPreview(
    edition({
      around: [aroundCard],
      around_locked: true,
    }),
  ),
  false,
  "Around alone is not enough",
);
assert.equal(
  isEmailEditionLockedForAutoPreview(
    edition({
      lead,
      lead_locked: true,
      around: [aroundCard],
      around_locked: true,
    }),
  ),
  true,
);
assert.equal(
  isEmailEditionLockedForAutoPreview(
    edition({
      lead,
      lead_locked: true,
      around: [],
      around_locked: true,
    }),
  ),
  true,
  "empty locked Around still counts (array present)",
);

// --- decideAutoPreview ---
const locked = edition({
  lead,
  lead_locked: true,
  around: [aroundCard],
  around_locked: true,
});
const atEightEst = new Date("2026-12-10T13:00:00.000Z");

assert.deepEqual(
  decideAutoPreview({
    at: atEightEst,
    edition: locked,
    alreadyPreviewed: false,
  }),
  { attempt: true },
);

assert.deepEqual(
  decideAutoPreview({
    at: atEightEst,
    edition: locked,
    alreadyPreviewed: true,
  }),
  { attempt: false, reason: "already_previewed" },
);

assert.deepEqual(
  decideAutoPreview({
    at: atEightEst,
    edition: edition({ lead, lead_locked: true }),
    alreadyPreviewed: false,
  }),
  { attempt: false, reason: "unlocked" },
);

assert.deepEqual(
  decideAutoPreview({
    at: new Date("2026-12-10T12:00:00.000Z"), // 7:00am EST
    edition: locked,
    alreadyPreviewed: false,
  }),
  { attempt: false, reason: "outside_window" },
);

assert.deepEqual(
  decideAutoPreview({
    at: atEightEst,
    isSunday: true,
    edition: locked,
    alreadyPreviewed: false,
  }),
  { attempt: false, reason: "sunday" },
);

// Retry story: unlocked at 8:00, locked by 8:15 → second tick sends.
assert.deepEqual(
  decideAutoPreview({
    at: new Date("2026-12-10T13:00:00.000Z"),
    edition: edition(),
    alreadyPreviewed: false,
  }),
  { attempt: false, reason: "unlocked" },
);
assert.deepEqual(
  decideAutoPreview({
    at: new Date("2026-12-10T13:15:00.000Z"),
    edition: locked,
    alreadyPreviewed: false,
  }),
  { attempt: true },
);

console.log("test-letter-auto-preview: ok");
