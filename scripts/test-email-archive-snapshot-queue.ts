/**
 * Concurrent writeAllPublicSnapshots must not drop the newest AppData.
 * Also covers buildEmailArchiveSnapshot including today’s capture.
 *
 *   npx tsx scripts/test-email-archive-snapshot-queue.ts
 */
import assert from "node:assert/strict";
import {
  buildEmailArchiveSnapshot,
  writeAllPublicSnapshots,
} from "../src/lib/public-snapshots";
import { emptySectionHeaders } from "../src/lib/section-headers";
import type { AppData, EmailEditionSnapshot } from "../src/lib/types";

function emptyData(editions: EmailEditionSnapshot[]): AppData {
  return {
    sources: [],
    beats: [],
    stories: [],
    events: [],
    shows: [],
    schools: [],
    athletics: [],
    subscribers: [],
    unsubscribed: [],
    tips: [],
    event_tips: [],
    last_pull_at: null,
    editions: [],
    email_editions: editions,
    email_letter_sends: {},
    email_letter_previews: {},
    drafts: [],
    section_headers: emptySectionHeaders(),
  };
}

async function main() {
  const older: EmailEditionSnapshot = {
    date: "2026-12-15",
    captured_at: "2026-12-15T13:00:00.000Z",
    weather_line: null,
    lead: null,
    around: [],
    alerts: [],
    tonight: [],
    civic: [],
    sports: [],
  };

  const newer: EmailEditionSnapshot = {
    ...older,
    date: "2026-12-17",
    captured_at: "2026-12-17T13:00:00.000Z",
  };

  const archive = buildEmailArchiveSnapshot(
    emptyData([older, newer]),
    new Date("2026-12-17T14:00:00.000Z"),
  );
  assert.equal(archive.letters[0]?.date, "2026-12-17", "newest first");
  assert.ok(
    archive.letters.some((l) => l.date === "2026-12-17"),
    "archive includes live-sent date",
  );

  const first = emptyData([older]);
  const second = emptyData([older, newer]);

  // Overlapping writes: newest AppData must not be dropped on the floor.
  await Promise.all([
    writeAllPublicSnapshots(first),
    writeAllPublicSnapshots(second),
  ]);
  await writeAllPublicSnapshots(second);

  const after = buildEmailArchiveSnapshot(second);
  assert.ok(after.letters.some((l) => l.date === "2026-12-17"));

  console.log(
    "ok — email archive snapshot includes newest edition; writeAll queue safe",
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
