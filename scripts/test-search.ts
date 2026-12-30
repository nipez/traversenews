/**
 * Public search ranking, dates, civic rows, truncation, and caps.
 * Run: npm run test:search
 */
import assert from "node:assert/strict";
import { createSeedData } from "../src/lib/data/seed";
import { resetSeedCatalog } from "../src/lib/data/store";
import {
  SEARCH_GROUP_CAP,
  collapseEventSearchHits,
  searchAppData,
  truncateAtWord,
} from "../src/lib/search";
import { resetSiteCache } from "../src/lib/sites";
import type {
  AppData,
  EventItem,
  SchoolCalendarItem,
  Story,
} from "../src/lib/types";

function setSite(id: string) {
  process.env.SITE_ID = id;
  process.env.NEXT_PUBLIC_SITE_ID = id;
  resetSiteCache();
  resetSeedCatalog();
}

function story(overrides: Partial<Story> & Pick<Story, "id" | "title">): Story {
  return {
    source_id: "src_ticker",
    dek: "",
    url: `https://example.com/${overrides.id}`,
    published_at: "2026-12-28T15:00:00.000Z",
    is_original: false,
    body: null,
    image_url: null,
    byline: null,
    slug: null,
    ...overrides,
  };
}

function event(
  overrides: Partial<EventItem> & Pick<EventItem, "id" | "title" | "starts_at">,
): EventItem {
  return {
    place: "Traverse City",
    url: `https://example.com/events/${overrides.id}`,
    source_id: "src_visit_events",
    ...overrides,
  };
}

function school(
  overrides: Partial<SchoolCalendarItem> &
    Pick<SchoolCalendarItem, "id" | "title" | "starts_at">,
): SchoolCalendarItem {
  return {
    place: "Traverse City",
    url: "https://www.tcaps.net/calendar",
    source_id: "src_tcaps_cal",
    district: "TCAPS",
    ...overrides,
  };
}

function fixture(partial: Partial<AppData> = {}): AppData {
  const data = createSeedData();
  return {
    ...data,
    stories: partial.stories ?? [],
    events: partial.events ?? [],
    schools: partial.schools ?? [],
    athletics: partial.athletics ?? [],
  };
}

function wholeWords(text: string): string[] {
  return text
    .replace(/…$/, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

setSite("traverse");

const now = new Date("2026-12-30T17:00:00.000Z");

{
  const source =
    "Commissioners debated the harbor plan after a long public comment period.";
  const cut = truncateAtWord(source, 28);
  assert.ok(cut.endsWith("…"), "ellipsis when shortened");
  for (const word of wholeWords(cut)) {
    assert.ok(
      source.split(/\s+/).includes(word),
      `truncated token "${word}" is a whole word`,
    );
  }
  assert.equal(truncateAtWord("Short dek", 40), "Short dek");
  assert.equal(
    truncateAtWord("Supercalifragilisticexpialidocious", 10),
    "Supercalifragilisticexpialidocious",
    "never cuts a single long word mid-token",
  );
}

{
  const data = fixture({
    stories: [
      story({
        id: "stale",
        title: "Harbor dredging debate continues",
        dek: "County leaders met in September.",
        published_at: "2026-09-12T14:00:00.000Z",
      }),
      story({
        id: "fresh",
        title: "Harbor dredging vote set for January",
        dek: "Commissioners take up the channel this week.",
        published_at: "2026-12-28T14:00:00.000Z",
      }),
    ],
  });
  const results = searchAppData(data, "harbor", now);
  assert.equal(results.stories.length, 2, "both harbor stories match");
  assert.equal(
    results.stories[0].id,
    "fresh",
    "December story ranks before September",
  );
  assert.equal(results.stories[1].id, "stale", "stale September story follows");
  assert.ok(results.stories[0].date, "fresh story has a date");
  assert.match(results.stories[0].date ?? "", /Dec/);
  assert.match(results.stories[0].date ?? "", /2026/);
  assert.ok(results.stories[1].date, "stale story has a date");
  assert.match(results.stories[1].date ?? "", /Sep/);
}

{
  const data = fixture({
    stories: Array.from({ length: 15 }, (_, i) =>
      story({
        id: `cap-${i}`,
        title: `Harbor note ${i}`,
        published_at: `2026-12-${String(10 + (i % 18)).padStart(2, "0")}T12:00:00.000Z`,
      }),
    ),
  });
  const results = searchAppData(data, "harbor", now);
  assert.equal(results.stories.length, SEARCH_GROUP_CAP);
  assert.ok(results.stories.length <= 10, "story group capped around 10");
}

{
  const meetings: EventItem[] = [
    event({
      id: "meet-jan5",
      title: "City Commission",
      starts_at: "2027-01-05T23:00:00.000Z",
      place: "Government Center",
      url: "https://www.traversecitymi.gov/commission",
      source_id: "src_gt_cal",
    }),
    event({
      id: "meet-jan12",
      title: "City Commission",
      starts_at: "2027-01-12T23:00:00.000Z",
      place: "Government Center",
      url: "https://www.traversecitymi.gov/commission",
      source_id: "src_gt_cal",
    }),
  ];
  const data = fixture({ events: meetings });
  const results = searchAppData(data, "commission", now);
  assert.equal(
    results.civic.length,
    2,
    "each civic meeting date is its own result",
  );
  assert.equal(results.events.length, 0, "commission meetings stay in civic");
  const dates = results.civic.map((h) => h.date);
  assert.ok(dates[0] && dates[1], "civic results show dates");
  assert.notEqual(dates[0], dates[1], "civic dates are distinct");
  assert.ok(
    results.civic.every((h) => h.title === "City Commission"),
    "same meeting title kept on each date",
  );
}

{
  const listings: EventItem[] = [
    event({
      id: "show-a",
      title: "Harbor Lights Concert",
      starts_at: "2027-01-08T17:00:00.000Z",
      url: "https://example.com/harbor-lights",
    }),
    event({
      id: "show-a-dup",
      title: "Harbor Lights Concert",
      starts_at: "2027-01-08T20:00:00.000Z",
      url: "https://example.com/harbor-lights",
    }),
    event({
      id: "show-b",
      title: "Harbor Lights Concert",
      starts_at: "2027-01-09T17:00:00.000Z",
      url: "https://example.com/harbor-lights",
    }),
    event({
      id: "show-past",
      title: "Harbor Lights Concert",
      starts_at: "2026-09-04T17:00:00.000Z",
      url: "https://example.com/harbor-lights-sept",
    }),
  ];
  const collapsed = collapseEventSearchHits(listings, () => "Visit TC", now);
  assert.equal(
    collapsed.filter((h) => (h.date ?? "").includes("Jan 8")).length,
    1,
    "same URL and same day collapse to one hit",
  );
  assert.ok(
    collapsed.some((h) => (h.date ?? "").includes("Jan 9")),
    "Jan 9 kept as its own result",
  );

  const data = fixture({ events: listings });
  const results = searchAppData(data, "harbor lights", now);
  assert.ok(
    results.events.length >= 2,
    "distinct concert dates stay separate",
  );
  const upcomingIdx = results.events.findIndex(
    (h) => !(h.dek ?? "").includes("Past"),
  );
  const pastIdx = results.events.findIndex((h) =>
    (h.dek ?? "").includes("Past"),
  );
  if (pastIdx >= 0 && upcomingIdx >= 0) {
    assert.ok(upcomingIdx < pastIdx, "upcoming events listed before past");
  }
  assert.ok(
    results.events.every((h) => h.date),
    "every event result has a date",
  );
}

{
  const data = fixture({
    schools: [
      school({
        id: "noschool",
        title: "No school — winter break",
        starts_at: "2027-01-04T17:00:00.000Z",
      }),
    ],
  });
  const results = searchAppData(data, "winter break", now);
  assert.equal(results.schools.length, 1, "school row matches");
  assert.ok(results.schools[0].date, "school result shows a date");
  assert.match(results.schools[0].date ?? "", /Jan/);
  assert.match(results.schools[0].date ?? "", /2027/);
}

{
  const longDek =
    "The planning commission reviewed the waterfront overlay after neighbors asked for a slower timeline on the hotel conversion.";
  const data = fixture({
    stories: [
      story({
        id: "longdek",
        title: "Waterfront overlay hearing",
        dek: longDek,
        published_at: "2026-12-29T12:00:00.000Z",
      }),
    ],
  });
  const results = searchAppData(data, "waterfront", now);
  const dek = results.stories[0]?.dek ?? "";
  assert.ok(dek.length > 0, "dek present");
  if (dek.endsWith("…")) {
    const last = wholeWords(dek).pop() ?? "";
    assert.ok(
      longDek.split(/\s+/).includes(last),
      "search dek truncation stops on a whole word",
    );
  }
}

console.log("test-search: ok");
