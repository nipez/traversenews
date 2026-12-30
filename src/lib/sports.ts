import { looksLikeUmVarsity } from "@/lib/around";
import { isRecordEagleStory } from "@/lib/paywall";
import { getSiteId } from "@/lib/sites";
import { isPreferredSportsSource } from "@/lib/source-lanes";
import type { Source, Story } from "@/lib/types";

const SPORTS_BEATS = new Set(["beat_sports", "beat_hs_sports"]);

const PREP_SPORT_MARKERS = [
  "football",
  "basketball",
  "soccer",
  "volleyball",
  "baseball",
  "softball",
  "hockey",
  "lacrosse",
  "wrestling",
  "tennis",
  "golf",
  "swim",
  "diving",
  "track",
  "cross country",
  "invitational",
  "mhsaa",
];

const PREP_TEAM_MARKERS = [
  "pioneer",
  "skyline",
  "dexter",
  "saline",
  "chelsea",
  "ypsilanti",
  "ypsi",
  "big reds",
  "hornets",
  "grizzlies",
  "huron high",
  "huron hs",
  "milan",
  "lincoln consolidated",
  "railsplitters",
];

/**
 * Washtenaw prep headline already pulled on a general desk (Sun Times Big Reds,
 * Saline–Skyline invitational). Requires a team + a sport — "Huron River" alone
 * is not sports. Never invents a score.
 */
export function looksLikeWashtenawPrep(input: {
  title: string;
  dek?: string;
  url: string;
}): boolean {
  if (looksLikeUmVarsity(input)) return false;
  const title = input.title.toLowerCase();
  if (/\bhuron river\b/.test(title)) return false;
  const team = PREP_TEAM_MARKERS.some((m) => title.includes(m));
  const sport = PREP_SPORT_MARKERS.some((m) => title.includes(m));
  if (team && sport) return true;
  if (/\bhigh school\b/.test(title) && sport) return true;
  if (/\bmhsaa\b/.test(title)) return true;
  return false;
}

const SPORTS_JUNK_TITLE = [
  "sports fishery",
  "hidden in plain sight",
];

export function looksLikeSportsJunk(title: string): boolean {
  const t = title.toLowerCase();
  return SPORTS_JUNK_TITLE.some((m) => t.includes(m));
}

/** National / non-local wires that do not belong on the bay sports page. */
export function looksLikeNonLocalSports(title: string): boolean {
  const t = title.toLowerCase();
  if (/\bpwhl\b/.test(t)) return true;
  if (/\bdetroit clutch\b/.test(t)) return true;
  if (/\bdetroit lions\b/.test(t)) return true;
  if (/\blions look to\b/.test(t)) return true;
  if (/\bwhat'?s your prediction\b/.test(t)) return true;
  if (/\btake part in our\b/.test(t) && /\bpoll\b/.test(t)) return true;
  if (/\bacl tears remain\b/.test(t)) return true;
  return false;
}

/** Prefer a printed date in the headline over a weekday-only stamp. */
export function sportsHeadlineDateLabel(
  title: string,
  publishedAt: string,
  formatDay: (iso: string) => string,
): string {
  const m = title.match(
    /\b(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s*[-–]\s*(\d{1,2})\/(\d{1,2})\/(\d{4}))?/,
  );
  if (m) {
    const start = `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
    if (m[4] && m[5] && m[6]) {
      const end = `${m[6]}-${m[4].padStart(2, "0")}-${m[5].padStart(2, "0")}`;
      return `${formatDay(`${start}T17:00:00.000Z`)}–${formatDay(`${end}T17:00:00.000Z`)}`;
    }
    return formatDay(`${start}T17:00:00.000Z`);
  }
  return formatDay(publishedAt);
}

/** Prefer free sports wire when ranking / deduping against Record-Eagle. */
const PREFERRED_SPORTS_SOURCE_IDS = new Set(["src_910_sports"]);

export type SportsStory = Story & {
  source_name: string;
  beat_id: string;
};

function sportsRank(story: Story, source?: Source): number {
  if (isPreferredSportsSource(source, story.source_id)) return 2;
  if (PREFERRED_SPORTS_SOURCE_IDS.has(story.source_id)) return 2;
  if (isRecordEagleStory(story)) return 0;
  return 1;
}

/**
 * Pulled sports headlines only (beat_sports + beat_hs_sports).
 * Prefer 9&10 when both exist; newest as tiebreaker. Never invents games or scores.
 */
export function selectSportsStories(
  stories: Story[],
  sources: Source[],
  options: { limit?: number } = {},
): SportsStory[] {
  const limit = options.limit ?? 40;
  const byId = new Map(sources.map((s) => [s.id, s]));

  return stories
    .filter((s) => !s.is_original)
    .filter((s) => s.title.trim() && s.url.trim())
    .filter((s) => !looksLikeUmVarsity(s))
    .filter((s) => !looksLikeSportsJunk(s.title))
    .filter((s) => !looksLikeNonLocalSports(s.title))
    .filter((s) => {
      const src = byId.get(s.source_id);
      if (src != null && SPORTS_BEATS.has(src.beat_id)) return true;
      return getSiteId() === "ann-arbor" && looksLikeWashtenawPrep(s);
    })
    .sort((a, b) => {
      const rankDiff =
        sportsRank(b, byId.get(b.source_id)) -
        sportsRank(a, byId.get(a.source_id));
      if (rankDiff !== 0) return rankDiff;
      return (
        new Date(b.published_at).getTime() - new Date(a.published_at).getTime()
      );
    })
    .slice(0, limit)
    .map((s) => {
      const src = byId.get(s.source_id)!;
      return {
        ...s,
        source_name: src.name,
        beat_id: src.beat_id,
      };
    });
}
