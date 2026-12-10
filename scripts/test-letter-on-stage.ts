/**
 * Morning letter “On stage”: live venues from AppData.shows (Opera House,
 * Alluvion, Old Town, …) — never AMC / Bay / State film showtimes.
 *
 *   npm run test:letter-on-stage
 */
import assert from "node:assert/strict";
import { detroitWallToUtc } from "../src/lib/dates";
import { buildEmailEditionSnapshot } from "../src/lib/email-editions";
import { buildMorningLetter } from "../src/lib/email-letter";
import {
  isLiveShowSource,
  selectOnStageShows,
  showListingToLetterCard,
} from "../src/lib/shows";
import type { AppData, ShowListing, Source } from "../src/lib/types";

const sources: Source[] = [
  {
    id: "src_city_opera",
    name: "City Opera House",
    beat_id: "beat_shows",
    homepage: "https://www.cityoperahouse.org/",
    feed_url: "https://www.cityoperahouse.org/events",
    pull_method: "html",
    enabled: true,
    notes: "",
    lane: "shows",
  },
  {
    id: "src_alluvion",
    name: "The Alluvion",
    beat_id: "beat_shows",
    homepage: "https://www.thealluvion.org/",
    feed_url: "https://www.thealluvion.org/tickets",
    pull_method: "html",
    enabled: true,
    notes: "",
    lane: "shows",
  },
  {
    id: "src_amc_cherry",
    name: "AMC Cherry Blossom 14",
    beat_id: "beat_shows",
    homepage: "https://www.amctheatres.com/",
    feed_url: null,
    pull_method: "html",
    enabled: true,
    notes: "",
    lane: "shows",
  },
  {
    id: "src_bay_theatre",
    name: "The Bay Theatre",
    beat_id: "beat_shows",
    homepage: "https://thebaytheatre.org/",
    feed_url: null,
    pull_method: "html",
    enabled: true,
    notes: "",
    lane: "shows",
  },
  {
    id: "src_state_theatre",
    name: "State Theatre / Bijou",
    beat_id: "beat_shows",
    homepage: "https://stateandbijou.org/",
    feed_url: null,
    pull_method: "html",
    enabled: true,
    notes: "",
    lane: "shows",
  },
];

const at = new Date("2026-12-10T16:00:00.000Z"); // Thu morning Detroit window

const shows: ShowListing[] = [
  {
    id: "show_opera_motown",
    title: "A Magical Motown Christmas",
    venue: "City Opera House",
    starts_at: detroitWallToUtc(2026, 12, 12, 0, 0, 0).toISOString(),
    times: ["7:30 PM"],
    url: "https://www.cityoperahouse.org/events/motown-xmas",
    source_id: "src_city_opera",
    time_unknown: true,
  },
  {
    id: "show_alluvion_jazz",
    title:
      "Thursday Night Jazz 4 All w/ The Jeff Haas Trio feat Laurie Sears + Lisa Flahive",
    venue: "The Alluvion",
    starts_at: detroitWallToUtc(2026, 12, 10, 19, 0, 0).toISOString(),
    times: ["7:00 PM"],
    url: "https://www.thealluvion.org/tickets",
    source_id: "src_alluvion",
  },
  {
    id: "show_alluvion_marcus",
    title:
      "The Alluvion Jazz Series Presents: Marcus Elliot's Africa/Brass - John Coltrane Tribute",
    venue: "The Alluvion",
    starts_at: detroitWallToUtc(2026, 12, 12, 0, 0, 0).toISOString(),
    times: ["8:00 PM"],
    url: "https://www.thealluvion.org/tickets",
    source_id: "src_alluvion",
    time_unknown: true,
  },
  {
    id: "show_alluvion_extra",
    title: "Big Fun + DJ Ras Marco - Funky Fun Mondays",
    venue: "The Alluvion",
    starts_at: detroitWallToUtc(2026, 12, 14, 0, 0, 0).toISOString(),
    times: ["8:00 PM"],
    url: "https://www.thealluvion.org/tickets",
    source_id: "src_alluvion",
    time_unknown: true,
  },
  {
    id: "show_amc_film",
    title: "The Cat in the Hat",
    venue: "AMC Cherry Blossom 14",
    starts_at: detroitWallToUtc(2026, 12, 10, 14, 0, 0).toISOString(),
    times: ["2:00 PM", "5:00 PM", "8:00 PM"],
    url: "https://www.amctheatres.com/movies",
    source_id: "src_amc_cherry",
  },
  {
    id: "show_bay_film",
    title: "Wild Horse Nine",
    venue: "The Bay Theatre",
    starts_at: detroitWallToUtc(2026, 12, 10, 19, 0, 0).toISOString(),
    times: ["7:00 PM"],
    url: "https://thebaytheatre.org/",
    source_id: "src_bay_theatre",
  },
  {
    id: "show_state_film",
    title: "INK",
    venue: "The State Theatre",
    starts_at: detroitWallToUtc(2026, 12, 11, 19, 0, 0).toISOString(),
    times: ["7:00 PM"],
    url: "https://stateandbijou.org/",
    source_id: "src_state_theatre",
  },
  {
    id: "show_opera_far",
    title: "Guys on Ice: The Ice Fishing Musical",
    venue: "City Opera House",
    starts_at: detroitWallToUtc(2027, 1, 31, 0, 0, 0).toISOString(),
    times: ["2:00 PM"],
    url: "https://www.cityoperahouse.org/events/guys-on-ice%3A--the-ice-fishing-musical",
    source_id: "src_city_opera",
    time_unknown: true,
  },
];

assert.equal(isLiveShowSource("src_city_opera"), true);
assert.equal(isLiveShowSource("src_amc_cherry"), false);

const picked = selectOnStageShows(shows, {
  now: at,
  limit: 4,
  horizonDays: 7,
  maxPerSource: 2,
});
assert.equal(picked.length, 3, "Opera + 2 Alluvion (cap), no films");
assert.ok(picked.every((s) => isLiveShowSource(s.source_id)));
assert.ok(picked.some((s) => s.title === "A Magical Motown Christmas"));
assert.equal(
  picked.filter((s) => s.source_id === "src_alluvion").length,
  2,
  "maxPerSource 2 for Alluvion",
);
assert.ok(!picked.some((s) => /Cat in the Hat|Wild Horse|INK/i.test(s.title)));

const motownCard = showListingToLetterCard(shows[0]!);
assert.equal(motownCard.time_unknown, undefined);
assert.match(
  new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Detroit",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(motownCard.starts_at)),
  /7:30/,
);

const empty = selectOnStageShows([], { now: at });
assert.deepEqual(empty, []);

const data = {
  beats: [],
  sources,
  stories: [],
  events: [],
  athletics: [],
  schools: [],
  shows,
  drafts: [],
  tips: [],
  event_tips: [],
  subscribers: [],
  unsubscribed: [],
  last_pull_at: null,
  editions: [],
  email_editions: [],
  section_headers: {},
} as unknown as AppData;

const letter = buildEmailEditionSnapshot(data, at);
assert.ok(letter.on_stage);
assert.equal(letter.on_stage!.length, 3);
assert.ok(
  letter.on_stage!.some((e) => e.title === "A Magical Motown Christmas"),
);
assert.ok(
  letter.on_stage!.every(
    (e) =>
      e.place === "City Opera House" || e.place === "The Alluvion",
  ),
);

const emptyLetter = buildEmailEditionSnapshot(
  { ...data, shows: [] },
  at,
);
assert.deepEqual(emptyLetter.on_stage, []);

const built = buildMorningLetter(letter);
assert.match(built.html, /On stage/i);
assert.match(built.html, /A Magical Motown Christmas/);
assert.match(built.html, /cityoperahouse\.org\/events\/motown-xmas/);
assert.match(built.html, /The Alluvion/);
assert.doesNotMatch(built.html, /Cat in the Hat/);
assert.doesNotMatch(built.html, /Wild Horse Nine/);

const emptyBuilt = buildMorningLetter(emptyLetter);
assert.doesNotMatch(emptyBuilt.html, /On stage/i);

const legacyBuilt = buildMorningLetter({
  ...letter,
  on_stage: undefined,
});
assert.doesNotMatch(legacyBuilt.html, /On stage/i);

console.log("ok — on_stage picks live venues only; empty hides section");
