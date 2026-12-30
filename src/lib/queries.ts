import {
  dedupeEvents,
  eventInUpcomingWindow,
  isCivicEvent,
  looksLikeSchoolOperationalDay,
} from "@/lib/events";
import {
  getEmailSnapshot,
  getHomeSnapshot,
  getPageCopySnapshot,
  getSectionHeadersSnapshot,
} from "@/lib/public-snapshots";
import { resolveHomeHero } from "@/lib/section-headers";
import type { EventItem } from "@/lib/types";
import { getTodaysWeatherLine } from "@/lib/weather";

export async function getHomepageData() {
  // Public homepage: one compact snapshot key. Clustering runs on write
  // (pull/import), not on every visitor GET. Weather is a second cheap
  // KV get (public:weather) — never an NWS fetch here.
  const [snap, weatherLine, headers, pageCopy] = await Promise.all([
    getHomeSnapshot(),
    getTodaysWeatherLine().catch(() => null),
    getSectionHeadersSnapshot(),
    getPageCopySnapshot(),
  ]);
  const hero = resolveHomeHero(headers.headers.home);

  return {
    lead: snap.lead,
    around: snap.around,
    weekendEvents: snap.weekendEvents,
    civic: snap.civic,
    alerts: snap.alerts,
    weatherLine,
    heroSrc: hero.src,
    heroAlt: hero.alt,
    heroDek: pageCopy.copy.hero_dek,
  };
}

export function civicEvents(
  events: EventItem[],
  sources: { id: string; beat_id: string }[],
  nowMs = Date.now(),
): EventItem[] {
  const now = new Date(nowMs);
  return dedupeEvents(events)
    .filter((e) => isCivicEvent(e, sources))
    .filter((e) => !looksLikeSchoolOperationalDay(e.title))
    .filter((e) => eventInUpcomingWindow(e, now));
}

/**
 * Live morning-email preview — compact public:email snapshot.
 * Does not invent copy; does not send mail; no full-store load on GET.
 * Overlays today’s cached weather when the letter row has none yet.
 */
export async function getEmailPreviewData() {
  const snap = await getEmailSnapshot();
  let letter = snap.letter;
  if (!letter.weather_line) {
    const line = await getTodaysWeatherLine().catch(() => null);
    if (line) letter = { ...letter, weather_line: line };
  }
  return { letter, live: true as const };
}
