/**
 * QC section filters: events/civic, shows titles, sports dedupe, dates.
 * Run: npx tsx scripts/test-qc-sections.ts
 */
import assert from "node:assert/strict";
import {
  dedupeAthleticsMatchups,
  athleticsHasOpponent,
} from "../src/lib/athletics";
import { formatEventWhenParts } from "../src/lib/dates";
import {
  isCivicEvent,
  isPublicEventsListing,
  looksLikeLowValueListing,
  looksLikeMeeting,
  looksLikeSchoolOperationalDay,
} from "../src/lib/events";
import {
  collapseShowRuns,
  normalizeShowTitle,
} from "../src/lib/shows";
import {
  looksLikeNonLocalSports,
  sportsHeadlineDateLabel,
} from "../src/lib/sports";
import { formatShortDate } from "../src/lib/dates";
import type { AthleticsGame, EventItem, ShowListing } from "../src/lib/types";

const sources = [
  { id: "src_tadl", beat_id: "beat_events" },
  { id: "src_tcaps", beat_id: "beat_schools" },
  { id: "src_civicweb", beat_id: "beat_government" },
];

{
  assert.equal(looksLikeLowValueListing("Early Closure ~ 6:00pm"), true);
  assert.equal(looksLikeLowValueListing("Chair Yoga at East Bay"), false);
  assert.equal(looksLikeMeeting("Finance/ Facilities Committee"), true);
  assert.equal(looksLikeSchoolOperationalDay("Count Day"), true);
  assert.equal(looksLikeSchoolOperationalDay("Early Release Day"), true);
  assert.equal(looksLikeSchoolOperationalDay("North Ed: All Staff Check-In"), true);
  assert.equal(
    looksLikeSchoolOperationalDay("TCAPS Board of Education Meeting"),
    false,
  );
}

{
  const closure: EventItem = {
    id: "e1",
    title: "Early Closure ~ 6:00pm",
    starts_at: "2026-12-30T23:00:00.000Z",
    place: "TADL",
    url: null,
    source_id: "src_tadl",
  };
  const committee: EventItem = {
    ...closure,
    id: "e2",
    title: "Finance/ Facilities Committee",
  };
  const yoga: EventItem = {
    ...closure,
    id: "e3",
    title: "Chair Yoga at East Bay",
  };
  assert.equal(isPublicEventsListing(closure, sources), false);
  assert.equal(isPublicEventsListing(committee, sources), false);
  assert.equal(isCivicEvent(committee, sources), true);
  assert.equal(isPublicEventsListing(yoga, sources), true);

  const countDay: EventItem = {
    id: "e4",
    title: "Count Day",
    starts_at: "2026-02-10T05:00:00.000Z",
    place: "TCAPS",
    url: null,
    source_id: "src_tcaps",
  };
  const board: EventItem = {
    ...countDay,
    id: "e5",
    title: "TCAPS Board of Education Meeting-Organizational",
  };
  assert.equal(isCivicEvent(countDay, sources), false);
  assert.equal(isCivicEvent(board, sources), true);
}

{
  // 11:00 AM Detroit on Dec 30 2026 = 16:00 UTC (EST, UTC-5)
  const morning = formatEventWhenParts(
    "2026-12-30T16:00:00.000Z",
    new Date("2026-12-30T15:00:00.000Z"),
  );
  assert.equal(morning.dayLabel, "TODAY");
  const evening = formatEventWhenParts(
    "2026-12-30T22:30:00.000Z",
    new Date("2026-12-30T15:00:00.000Z"),
  );
  assert.equal(evening.dayLabel, "TONIGHT");
}

{
  assert.equal(
    normalizeShowTitle('Youth Entertainment Showcase: Elk Rapids & Kinglsey'),
    "Youth Entertainment Showcase: Elk Rapids & Kingsley",
  );
  assert.equal(
    normalizeShowTitle('Here:Say Storytelling Presents: “Family Ties”'),
    'Here:Say Storytelling Presents: "Family Ties"',
  );

  const movie = (day: string, id: string): ShowListing => ({
    id,
    title: "Jumanji: Open World",
    venue: "AMC Cherry Blossom 14",
    starts_at: `${day}T17:00:00.000Z`,
    ends_at: null,
    times: ["7:00 PM"],
    url: null,
    source_id: "src_amc_cherry",
  });
  const runs = collapseShowRuns([
    movie("2026-12-30", "a"),
    movie("2026-12-31", "b"),
    movie("2027-01-01", "c"),
  ]);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].times.includes("7:00 PM"), true);
}

{
  const central: AthleticsGame = {
    id: "g1",
    title: "Junior Varsity Boys Basketball vs. Traverse City West High School",
    starts_at: "2026-01-05T00:00:00.000Z",
    place: "Central",
    url: null,
    source_id: "src_tcc_ath",
    school: "Central",
  };
  const west: AthleticsGame = {
    id: "g2",
    title: "Junior Varsity Boys Basketball at Traverse City Central High School",
    starts_at: "2026-01-05T00:00:00.000Z",
    place: "Traverse City Central High School",
    url: null,
    source_id: "src_tcw_ath",
    school: "West",
  };
  const merged = dedupeAthleticsMatchups([central, west]);
  assert.equal(merged.length, 1);
  assert.match(merged[0].title, /vs\./i);

  const lonely: AthleticsGame = {
    ...central,
    id: "g3",
    title: "Junior Varsity Boys Basketball",
  };
  assert.equal(athleticsHasOpponent(lonely), false);
}

{
  assert.equal(
    looksLikeNonLocalSports(
      "Hilary Knight named PWHL Player of the Week as Detroit Clutch extend point streak",
    ),
    true,
  );
  assert.equal(
    looksLikeNonLocalSports(
      "Lions look to finish the regular season strong: What’s your prediction? Take part in our 9&10 News poll",
    ),
    true,
  );
  assert.equal(
    looksLikeNonLocalSports("Boyne City girls off to 6-0 start"),
    false,
  );
  const label = sportsHeadlineDateLabel(
    "Today in Sports: 12/30/2026",
    "2026-12-29T20:00:00.000Z",
    formatShortDate,
  );
  assert.match(label, /Dec 30/);
}

console.log("test-qc-sections: ok");
