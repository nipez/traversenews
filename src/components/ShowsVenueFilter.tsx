"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  detroitDayKey,
  formatCivicDate,
  formatShowDateRange,
  parseEventStartsAt,
} from "@/lib/dates";
import {
  collapseShowRuns,
  isCinemaShowSource,
  normalizeShowTitle,
  venuesPresentInListings,
  type CollapsedShowRun,
} from "@/lib/shows";
import type { ShowListing } from "@/lib/types";

type TimeTab = "today" | "week" | "later";
type KindTab = "all" | "movies" | "stage";

function labelFromDayKey(key: string): string {
  const noon = parseEventStartsAt(`${key}T12:00`);
  const d = noon ?? new Date(`${key}T12:00:00`);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Detroit",
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(d);
}

function runRange(item: CollapsedShowRun): string | null {
  const end = item.run_end_at || item.ends_at;
  if (!end) return null;
  if (detroitDayKey(end) === detroitDayKey(item.starts_at)) return null;
  return formatShowDateRange(item.starts_at, end);
}

function listingActiveOnDay(item: ShowListing, dayKey: string): boolean {
  const start = detroitDayKey(item.starts_at);
  const end = item.ends_at ? detroitDayKey(item.ends_at) : start;
  return start <= dayKey && end >= dayKey;
}

function groupByStartDay(items: CollapsedShowRun[]) {
  const groups = new Map<string, CollapsedShowRun[]>();
  for (const item of items) {
    const key = detroitDayKey(item.starts_at);
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, list]) => ({
      key,
      dayLabel: labelFromDayKey(key),
      items: [...list].sort((a, b) => a.title.localeCompare(b.title)),
    }));
}

function ShowDay({
  group,
}: {
  group: ReturnType<typeof groupByStartDay>[number];
}) {
  return (
    <>
      <li className="civic-month-hed">{group.dayLabel}</li>
      {group.items.map((item) => {
        const d = formatCivicDate(item.starts_at);
        const range = runRange(item);
        const titleText = normalizeShowTitle(item.title);
        const title = item.url ? (
          <a href={item.url} target="_blank" rel="noopener noreferrer">
            {titleText}
          </a>
        ) : (
          titleText
        );
        return (
          <li key={item.id} className="civic-agenda-row">
            <div className="civic-datebox">
              <div className="civic-datebox-dow">{d.day}</div>
              <div className="civic-datebox-day">{d.label}</div>
              <div className="civic-datebox-month">{d.monthAbbr}</div>
            </div>
            <div className="civic-agenda-copy">
              <p className="civic-agenda-title">{title}</p>
              <p className="civic-agenda-place">{item.venue}</p>
              {range ? <p className="civic-agenda-place">{range}</p> : null}
            </div>
          </li>
        );
      })}
    </>
  );
}

function ShowAgenda({
  groups,
  empty,
}: {
  groups: ReturnType<typeof groupByStartDay>;
  empty?: string;
}) {
  if (groups.length === 0) {
    return empty ? <li className="civic-empty">{empty}</li> : null;
  }
  return (
    <>
      {groups.map((group) => (
        <ShowDay key={group.key} group={group} />
      ))}
    </>
  );
}

/**
 * /shows: Today | This week | Later, plus Movies / Stage.
 * Daily cinema rows collapse to a run so the page is not a 17k-pixel wall.
 */
export function ShowsVenueFilter({
  thisWeek,
  coming,
}: {
  thisWeek: ShowListing[];
  coming: ShowListing[];
}) {
  const [activeVenue, setActiveVenue] = useState<string | null>(null);
  const [timeTab, setTimeTab] = useState<TimeTab>("today");
  const [kindTab, setKindTab] = useState<KindTab>("all");
  const todayKey = detroitDayKey(new Date());

  const all = useMemo(() => [...thisWeek, ...coming], [thisWeek, coming]);

  const venues = useMemo(() => venuesPresentInListings(all), [all]);

  const scoped = useMemo(() => {
    return all.filter((s) => {
      if (activeVenue && s.venue !== activeVenue) return false;
      if (kindTab === "movies" && !isCinemaShowSource(s.source_id)) return false;
      if (kindTab === "stage" && isCinemaShowSource(s.source_id)) return false;
      return true;
    });
  }, [all, activeVenue, kindTab]);

  const todayListings = useMemo(
    () => scoped.filter((s) => listingActiveOnDay(s, todayKey)),
    [scoped, todayKey],
  );
  const weekListings = useMemo(
    () =>
      scoped.filter((s) => {
        const start = detroitDayKey(s.starts_at);
        return start >= todayKey && thisWeek.some((w) => w.id === s.id);
      }),
    [scoped, thisWeek, todayKey],
  );
  const laterListings = useMemo(
    () => scoped.filter((s) => coming.some((c) => c.id === s.id)),
    [scoped, coming],
  );

  const visible =
    timeTab === "today"
      ? todayListings
      : timeTab === "week"
        ? weekListings
        : laterListings;

  const groups = useMemo(
    () => groupByStartDay(collapseShowRuns(visible)),
    [visible],
  );

  const filterEmpty = visible.length === 0;

  return (
    <>
      <div
        className="sports-week-filters shows-time-tabs"
        role="tablist"
        aria-label="Show dates"
      >
        {(
          [
            ["today", "Today"],
            ["week", "This week"],
            ["later", "Later"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={timeTab === id}
            className={
              timeTab === id
                ? "sports-week-chip sports-week-chip-on"
                : "sports-week-chip"
            }
            onClick={() => setTimeTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        className="sports-week-filters shows-kind-tabs"
        role="tablist"
        aria-label="Movies or stage"
      >
        {(
          [
            ["all", "All"],
            ["movies", "Movies"],
            ["stage", "Stage"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={kindTab === id}
            className={
              kindTab === id
                ? "sports-week-chip sports-week-chip-on"
                : "sports-week-chip"
            }
            onClick={() => setKindTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {venues.length > 0 ? (
        <div
          className="sports-week-filters shows-venue-filters"
          role="toolbar"
          aria-label="Venue filter"
        >
          {venues.map((venue) => {
            const on = activeVenue === venue;
            return (
              <button
                key={venue}
                type="button"
                className={
                  on
                    ? "sports-week-chip sports-week-chip-on"
                    : "sports-week-chip"
                }
                aria-pressed={on}
                onClick={() =>
                  setActiveVenue((cur) => (cur === venue ? null : venue))
                }
              >
                {venue}
              </button>
            );
          })}
        </div>
      ) : null}

      {filterEmpty ? (
        <ul className="civic-agenda">
          <li className="civic-empty">
            {timeTab === "today"
              ? "No movies or plays listed for today."
              : "Nothing listed for this filter."}
          </li>
        </ul>
      ) : (
        <ul className="civic-agenda">
          <ShowAgenda groups={groups} />
        </ul>
      )}

      <p className="sports-foot">
        Also on <Link href="/events">Events</Link> /{" "}
        <Link href="/">Today</Link>.
      </p>
    </>
  );
}
