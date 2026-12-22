/**
 * Follow-up index: correctness vs pairwise textsLikelyFollowUp, plus a
 * synthetic archive-scale speed guard so Desk/pull stay under Worker CPU.
 *
 *   npm run test:followup-index-speed
 */
import assert from "node:assert/strict";
import {
  buildEmailEditionSnapshot,
  collectPastBayExclusion,
  MAX_EMAIL_EDITIONS,
  selectFreshAroundTheBay,
} from "../src/lib/email-editions";
import { MAX_EDITIONS } from "../src/lib/editions";
import { clusterStories } from "../src/lib/pull/cluster";
import {
  buildFollowUpIndex,
  clearStoryEntityCache,
  textsLikelyFollowUp,
} from "../src/lib/same-story";
import type {
  AppData,
  EditionSnapshot,
  EditionStoryCard,
  EmailEditionSnapshot,
  EmailStoryCard,
  Source,
  Story,
} from "../src/lib/types";

assert.equal(MAX_EDITIONS, 90);
assert.equal(MAX_EMAIL_EDITIONS, 90);

const sources: Source[] = [
  {
    id: "src_ticker",
    name: "The Ticker",
    beat_id: "beat_news",
    homepage: "https://www.traverseticker.com",
    feed_url: null,
    pull_method: "rss",
    enabled: true,
    notes: "",
  },
  {
    id: "src_910",
    name: "9&10 News",
    beat_id: "beat_news",
    homepage: "https://www.9and10news.com",
    feed_url: null,
    pull_method: "rss",
    enabled: true,
    notes: "",
  },
];

function dayOffset(base: string, days: number): string {
  const [y, m, d] = base.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function story(
  i: number,
  published_at: string,
  title: string,
  dek: string,
  source_id = "src_ticker",
): Story {
  return {
    id: `st_${i}`,
    title,
    dek,
    url: `https://example.com/story-${i}`,
    published_at,
    source_id,
    is_original: false,
    body: null,
    image_url: null,
    byline: null,
    slug: null,
  };
}

function emailCard(
  title: string,
  dek: string,
  url: string,
): EmailStoryCard {
  return { title, dek, url, sources: ["The Ticker"] };
}

function homeCard(
  title: string,
  dek: string,
  url: string,
  published_at: string,
): EditionStoryCard {
  return {
    title,
    dek,
    url,
    published_at,
    sources: ["9&10 News"],
    byline: null,
    slug: null,
    is_original: false,
  };
}

/** Index must agree with pairwise textsLikelyFollowUp on known pairs. */
{
  clearStoryEntityCache();
  const prior = {
    title:
      "Council on Monday may vote on $14.5M tax reimbursement for housing development",
    dek: "Cadillac City Council holds a public hearing Monday on a $14.5M Brownfield tax reimbursement plan for Allen Edwin Homes' proposed 75 single-family homes at Cadillac Junction.",
  };
  const follow = {
    title: "Cadillac Junction tax capture",
    dek: "City tax-capture plan for the housing project advances.",
  };
  const unrelated = {
    title: "TCAPS board reviews bus routes",
    dek: "School board looks at morning pickups.",
  };
  const index = buildFollowUpIndex([prior]);
  assert.equal(index.matches(follow), true);
  assert.equal(
    textsLikelyFollowUp(follow, prior),
    true,
    "pairwise still detects Cadillac Junction follow-up",
  );
  assert.equal(index.matches(unrelated), false);
  assert.equal(
    index.matches({
      title: "Petoskey ice rink opens early",
      dek: "Outdoor rink ready this weekend.",
    }),
    false,
  );
}

/** Archive-scale: build letter + homepage rematch stay well under Worker CPU. */
{
  clearStoryEntityCache();
  const today = "2026-12-22";
  const at = new Date("2026-12-22T12:00:00-05:00");
  const email_editions: EmailEditionSnapshot[] = [];
  const editions: EditionSnapshot[] = [];

  for (let i = 0; i < MAX_EMAIL_EDITIONS; i++) {
    const date = dayOffset(today, -(i + 1));
    const around = Array.from({ length: 6 }, (_, j) =>
      emailCard(
        `Past letter ${date} card ${j} about project Alpha${i % 40}`,
        `Dek for Alpha${i % 40} site at ${100 + (i % 50)} Front St with $${(i % 9) + 1}.2M plan.`,
        `https://example.com/letter/${date}/${j}`,
      ),
    );
    email_editions.push({
      date,
      captured_at: `${date}T12:00:00.000Z`,
      lead: emailCard(
        `Letter lead ${date}`,
        `Lead dek ${date}`,
        `https://example.com/letter/${date}/lead`,
      ),
      around,
      alerts: [],
      tonight: [],
      civic: [],
      sports: [],
      weather_line: null,
    });
  }

  for (let i = 0; i < MAX_EDITIONS; i++) {
    const date = dayOffset(today, -(i + 1));
    const published_at = `${date}T12:00:00.000Z`;
    editions.push({
      date,
      captured_at: published_at,
      lead: homeCard(
        `Home lead ${date}`,
        `Home lead dek`,
        `https://example.com/home/${date}/lead`,
        published_at,
      ),
      around: Array.from({ length: 12 }, (_, j) =>
        homeCard(
          `Home bay ${date} ${j} Beta${(i + j) % 55}`,
          `Bay dek Beta${(i + j) % 55} near ${(i * 3) % 80} Cass St.`,
          `https://example.com/home/${date}/${j}`,
          published_at,
        ),
      ),
      events: [],
      civic: [],
    });
  }

  const stories: Story[] = [];
  for (let i = 0; i < 80; i++) {
    stories.push(
      story(
        i,
        `${today}T08:00:00.000Z`,
        `Fresh headline ${i} covers Gamma${i} downtown`,
        `New reporting on Gamma${i} with no archive overlap ${i}.`,
        i % 2 === 0 ? "src_ticker" : "src_910",
      ),
    );
  }

  const data = {
    stories,
    sources,
    events: [],
    athletics: [],
    schools: [],
    shows: [],
    email_editions,
    editions,
    drafts: [],
    subscribers: [],
    unsubscribed: [],
    tips: [],
    event_tips: [],
    beats: [],
    section_headers: {},
    page_copy: {},
    last_pull_at: null,
  } as unknown as AppData;

  const corpus = collectPastBayExclusion(
    data.email_editions,
    data.editions,
    at,
  );
  assert.ok(corpus.followUpCards.length > 1000, "corpus is archive-scale");

  const t0 = Date.now();
  const letter = buildEmailEditionSnapshot(data, at);
  const letterMs = Date.now() - t0;
  assert.ok(letter.around.length > 0 || letter.lead, "letter built");
  assert.ok(
    letterMs < 5_000,
    `buildEmailEditionSnapshot took ${letterMs}ms (want <5s at archive scale)`,
  );

  const clusters = clusterStories(data.stories, data.sources);
  const t1 = Date.now();
  const bay = selectFreshAroundTheBay(clusters, data.editions, at, {
    email_editions: data.email_editions,
  });
  const bayMs = Date.now() - t1;
  assert.ok(Array.isArray(bay));
  assert.ok(
    bayMs < 5_000,
    `selectFreshAroundTheBay took ${bayMs}ms (want <5s at archive scale)`,
  );

  console.log(
    `ok follow-up index speed — letter ${letterMs}ms, bay ${bayMs}ms, followUpCards ${corpus.followUpCards.length}`,
  );
}
