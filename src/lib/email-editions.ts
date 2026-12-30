import { selectAlerts } from "@/lib/alerts";
import { looksLikeHardNews, selectAroundTheBay } from "@/lib/around";
import {
  athleticsSchoolLabel,
  filterAthleticsSlate,
  isVarsityGameTitle,
  selectThisWeekAthletics,
} from "@/lib/athletics";
import { detroitDayKey, detroitWallToUtc } from "@/lib/dates";
import {
  dedupeEvents,
  eventInUpcomingWindow,
  isCivicEvent,
  selectTonightEvents,
} from "@/lib/events";
import { isRecordEagleCluster } from "@/lib/paywall";
import { clusterStories } from "@/lib/pull/cluster";
import {
  FOLLOWUP_LOOKBACK_DAYS,
  FollowUpIndex,
  buildFollowUpIndex,
  textsLikelyFollowUp,
  type StoryText,
} from "@/lib/same-story";
import {
  selectOnStageShows,
  showListingToLetterCard,
} from "@/lib/shows";
import { sanitizePublicText } from "@/lib/text-encoding";
import type {
  AppData,
  ClusteredStory,
  EditionSnapshot,
  EmailAlertCard,
  EmailEditionSnapshot,
  EmailEventCard,
  EmailSportsCard,
  EmailStoryCard,
  EventItem,
} from "@/lib/types";

export { FOLLOWUP_LOOKBACK_DAYS } from "@/lib/same-story";

const DETROIT = "America/Detroit";

/** Soft ceiling so the letter archive cannot balloon KV. */
export const MAX_EMAIL_EDITIONS = 90;

/**
 * Prefer at least this many new Around-the-bay cards. Below that, ship a
 * shorter letter — never pad with yesterday’s heads.
 */
export const LETTER_AROUND_MIN_FRESH = 4;

/** Soft ceiling for bay cards in one morning letter. */
export const LETTER_AROUND_MAX = 6;

/**
 * Prefer at least this many new homepage / edition bay cards. Below that,
 * ship a shorter bay — never pad with yesterday’s heads.
 */
export const BAY_AROUND_MIN_FRESH = 8;

/** Soft ceiling for Around-the-bay cards on homepage / dated editions. */
export const BAY_AROUND_MAX = 18;

/**
 * Public homepage Around target: enough cards for 4–5 rows in the 2-column
 * grid so the main column balances the right rail.
 */
export const HOME_AROUND_TARGET_MIN = 8;
export const HOME_AROUND_TARGET_MAX = 10;

/** Wide candidate pool so scored top-24 cannot trap the bay in yesterday’s pile. */
export const BAY_CANDIDATE_POOL = 48;

/** Lead + around shape shared by letter and homepage edition snapshots. */
export type PriorBayCards = {
  lead?: { title: string; url?: string | null; dek?: string | null } | null;
  around?: Array<{ title: string; url?: string | null; dek?: string | null }>;
} | null | undefined;

/** Calendar date YYYY-MM-DD in America/Detroit. */
export function emailDetroitDateKey(at = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DETROIT,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

export function isValidEmailEditionDate(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date);
}

export function formatEmailEditionLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const utc = new Date(Date.UTC(y, m - 1, d, 17, 0, 0));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: DETROIT,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(utc);
}

export function upsertEmailEdition(
  editions: EmailEditionSnapshot[],
  snapshot: EmailEditionSnapshot,
): EmailEditionSnapshot[] {
  const next = editions.filter((e) => e.date !== snapshot.date);
  next.push(snapshot);
  next.sort((a, b) => b.date.localeCompare(a.date));
  return next.slice(0, MAX_EMAIL_EDITIONS);
}

/**
 * Add Detroit calendar days to a YYYY-MM-DD key (noon Detroit anchor — DST-safe
 * day step only, not a showtime).
 */
export function addDetroitCalendarDays(
  dayKey: string,
  daysToAdd: number,
): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  if (!y || !m || !d) return dayKey;
  const noon = detroitWallToUtc(y, m, d, 12, 0, 0);
  return detroitDayKey(
    new Date(noon.getTime() + daysToAdd * 24 * 60 * 60 * 1000),
  );
}

function normalizeLetterUrl(url: string | null | undefined): string {
  if (!url) return "";
  try {
    const u = new URL(url.trim());
    u.hash = "";
    const path = u.pathname.replace(/\/+$/, "") || "/";
    return `${u.protocol}//${u.hostname.toLowerCase()}${path}${u.search}`.toLowerCase();
  } catch {
    return url.trim().replace(/\/+$/, "").toLowerCase();
  }
}

function normalizeLetterHeadline(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Stable identity for letter cards: URL when present, else headline. */
export function letterCardIdentity(item: {
  title: string;
  url?: string | null;
}): string {
  const url = normalizeLetterUrl(item.url);
  if (url) return `url:${url}`;
  return `title:${normalizeLetterHeadline(item.title)}`;
}

function addIdentity(set: Set<string>, item: { title: string; url?: string | null }) {
  const id = letterCardIdentity(item);
  if (id !== "url:" && id !== "title:") set.add(id);
  const titleKey = `title:${normalizeLetterHeadline(item.title)}`;
  if (titleKey !== "title:") set.add(titleKey);
}

/**
 * Collect URL + headline identities from a prior edition’s lead + Around the
 * bay only (not events/civic). Used so today’s homepage / dated edition can
 * drop anything that already ran yesterday.
 */
export function collectPriorEditionBayIdentities(
  priorEdition: PriorBayCards,
): Set<string> {
  const set = new Set<string>();
  if (!priorEdition) return set;
  if (priorEdition.lead) addIdentity(set, priorEdition.lead);
  for (const card of priorEdition.around ?? []) addIdentity(set, card);
  return set;
}

/**
 * Collect URL + headline identities from yesterday’s published letter only.
 * Prefer collectPastBayExclusion for auto mix — that covers every past letter
 * and homepage edition (including Cadillac News / Benzie and other non-Desk feeds).
 */
export function collectPriorLetterIdentities(
  priorLetter: EmailEditionSnapshot | null | undefined,
): Set<string> {
  const set = collectPriorEditionBayIdentities(priorLetter);

  if (priorLetter) {
    for (const card of priorLetter.alerts) addIdentity(set, card);
    for (const card of priorLetter.tonight) addIdentity(set, card);
    for (const card of priorLetter.civic) addIdentity(set, card);
    for (const card of priorLetter.sports) addIdentity(set, card);
  }

  return set;
}

export function wasInPriorLetter(
  item: { title: string; url?: string | null },
  prior: Set<string>,
): boolean {
  if (prior.size === 0) return false;
  const url = normalizeLetterUrl(item.url);
  if (url && prior.has(`url:${url}`)) return true;
  const titleKey = `title:${normalizeLetterHeadline(item.title)}`;
  return titleKey !== "title:" && prior.has(titleKey);
}

function titleTokens(title: string): Set<string> {
  return new Set(
    normalizeLetterHeadline(title)
      .replace(/(ies)\b/g, "y")
      .replace(/(ses|xes|zes|ches|shes)\b/g, "")
      .replace(/s\b/g, "")
      .split(/\s+/)
      .filter((t) => t.length > 2),
  );
}

function tokenJaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

/** Boardman / sewage advisory spill — same incident across desks. */
function looksLikeBoardmanSewageAdvisory(title: string): boolean {
  const t = title.toLowerCase();
  const advisoryOrSpill =
    /advisory|sewage|spill|no[- ]?body[- ]contact/.test(t);
  if (!advisoryOrSpill) return false;
  return /boardman|sewage|level\s*[24]\s*advisory|no[- ]?body[- ]contact/.test(
    t,
  );
}

/**
 * True when two headlines are likely the same story (exact, cluster-strength
 * overlap, or a second-desk rewrite with the same key nouns).
 */
export function titlesLikelySameStory(a: string, b: string): boolean {
  const na = normalizeLetterHeadline(a);
  const nb = normalizeLetterHeadline(b);
  if (!na || !nb) return false;
  if (na === nb) return true;

  // Same Boardman sewage advisory from two desks → one card.
  if (looksLikeBoardmanSewageAdvisory(a) && looksLikeBoardmanSewageAdvisory(b)) {
    return true;
  }

  const ta = titleTokens(a);
  const tb = titleTokens(b);
  const overlap = tokenJaccard(ta, tb);
  if (overlap >= 0.62) return true;

  let shared = 0;
  let distinctiveShared = false;
  for (const t of ta) {
    if (!tb.has(t)) continue;
    shared += 1;
    if (t.length >= 8) distinctiveShared = true;
  }
  // "moratorium" + "data" + "center" style rewrites across desks.
  if (shared >= 3 && overlap >= 0.35) return true;
  return shared >= 2 && distinctiveShared && overlap >= 0.4;
}

function clusterMembers(
  cluster: ClusteredStory,
): Array<{ title: string; url: string; dek?: string | null }> {
  if (cluster.members?.length) {
    return cluster.members.map((m) => ({
      title: m.title,
      url: m.url,
      dek: cluster.dek,
    }));
  }
  return [{ title: cluster.title, url: cluster.url, dek: cluster.dek }];
}

function toStoryText(item: {
  title: string;
  dek?: string | null;
}): StoryText {
  return { title: item.title, dek: item.dek ?? null };
}

function asFollowUpIndex(
  priorFollowUps: StoryText[] | FollowUpIndex,
): FollowUpIndex {
  return priorFollowUps instanceof FollowUpIndex
    ? priorFollowUps
    : buildFollowUpIndex(priorFollowUps);
}

function clusterHitsExcluded(
  cluster: ClusteredStory,
  excluded: Set<string>,
  priorTitles: string[],
  priorFollowUps: StoryText[] | FollowUpIndex = [],
): boolean {
  const followUps = asFollowUpIndex(priorFollowUps);
  const members = clusterMembers(cluster);
  for (const member of members) {
    if (wasInPriorLetter(member, excluded)) return true;
    for (const priorTitle of priorTitles) {
      if (titlesLikelySameStory(priorTitle, member.title)) return true;
    }
    if (followUps.matches(toStoryText(member))) return true;
  }
  if (wasInPriorLetter(cluster, excluded)) return true;
  for (const priorTitle of priorTitles) {
    if (titlesLikelySameStory(priorTitle, cluster.title)) return true;
  }
  if (followUps.matches(toStoryText(cluster))) return true;
  return false;
}

/**
 * When a prior-letter / prior-edition (or stale) identity hits a cluster by
 * URL / title / rewrite-similarity / entity follow-up, exclude every member
 * URL + title so a second desk cannot follow the next day.
 */
export function expandExcludedWithClusterMembers(
  excluded: Set<string>,
  clusters: ClusteredStory[],
  priorCards?: PriorBayCards,
  priorFollowUps: StoryText[] | FollowUpIndex = [],
): Set<string> {
  const next = new Set(excluded);
  const followUps = asFollowUpIndex(priorFollowUps);
  const priorTitles: string[] = [];
  if (priorCards?.lead?.title) priorTitles.push(priorCards.lead.title);
  for (const card of priorCards?.around ?? []) {
    if (card.title) priorTitles.push(card.title);
  }

  let grew = true;
  while (grew) {
    grew = false;
    for (const cluster of clusters) {
      if (!clusterHitsExcluded(cluster, next, priorTitles, followUps)) {
        continue;
      }
      for (const member of clusterMembers(cluster)) {
        const before = next.size;
        addIdentity(next, member);
        if (next.size > before) grew = true;
      }
      addIdentity(next, cluster);
    }
  }

  return next;
}

export function mergeIdentitySets(...sets: Set<string>[]): Set<string> {
  const next = new Set<string>();
  for (const set of sets) {
    for (const value of set) next.add(value);
  }
  return next;
}

export function findPriorDetroitDaySnapshot<T extends { date: string }>(
  snapshots: T[] | null | undefined,
  at: Date,
): T | null {
  if (!snapshots?.length) return null;
  const yesterday = addDetroitCalendarDays(emailDetroitDateKey(at), -1);
  return snapshots.find((s) => s.date === yesterday) ?? null;
}

/**
 * How many Detroit calendar days of prior morning letters to exclude when
 * assembling today’s letter. Kept for callers/tests that still want a short
 * window; auto mix now uses the full letter + homepage archive instead.
 */
export const RECENT_LETTER_LOOKBACK_DAYS = 4;

/** Prefer at least this many prior editions when the calendar window is thin. */
export const RECENT_LETTER_MIN_EDITIONS = 3;

/**
 * Same-story rewrite lookback (Detroit calendar days). Exact URL / normalized
 * title matches ban forever (while the archive still holds them); fuzzy
 * second-outlet rewrites only match inside this window.
 */
export const SAME_STORY_LOOKBACK_DAYS = 21;

/** One prior bay/lead card from a letter or homepage edition archive. */
export type PastBayCard = {
  date: string;
  kind: "letter" | "homepage";
  title: string;
  url?: string | null;
  /** Dek / blurb when the archive stored one — used for follow-up entity match. */
  dek?: string | null;
};

/**
 * Complete auto-mix exclusion corpus: every lead + Around card from every
 * stored morning letter and homepage edition older than today. Alerts /
 * tonight / civic / sports on letters are included so a mailed alert head
 * cannot resurface as an Around card. Cadillac News / Benzie Record Patriot
 * and other non-Desk outlets count the same as Desk-picked cards.
 */
export type PastBayExclusion = {
  identities: Set<string>;
  /** Cards inside SAME_STORY_LOOKBACK_DAYS for title-rewrite matching. */
  recentCards: PastBayCard[];
  /**
   * Cards inside FOLLOWUP_LOOKBACK_DAYS (~120d) for entity follow-up matching
   * (named projects / sites / dollars in title+dek).
   */
  followUpCards: PastBayCard[];
  /** All prior bay/lead cards (identity source of truth). */
  allCards: PastBayCard[];
};

/**
 * Prior morning letters whose heads must not repeat today. Looks back
 * RECENT_LETTER_LOOKBACK_DAYS Detroit days, and fills to at least
 * RECENT_LETTER_MIN_EDITIONS older editions when available (weekends empty).
 */
export function findRecentEmailEditions(
  editions: EmailEditionSnapshot[] | null | undefined,
  at: Date,
  options: { lookbackDays?: number; minEditions?: number } = {},
): EmailEditionSnapshot[] {
  const lookbackDays = options.lookbackDays ?? RECENT_LETTER_LOOKBACK_DAYS;
  const minEditions = options.minEditions ?? RECENT_LETTER_MIN_EDITIONS;
  const today = emailDetroitDateKey(at);
  const oldest = addDetroitCalendarDays(today, -lookbackDays);
  const prior = [...(editions ?? [])]
    .filter((e) => e.date < today)
    .sort((a, b) => b.date.localeCompare(a.date));
  const inWindow = prior.filter((e) => e.date >= oldest);
  if (inWindow.length >= minEditions) return inWindow;
  return prior.slice(0, Math.max(inWindow.length, Math.min(minEditions, prior.length)));
}

/**
 * Merge URL / headline identities (and bay titles for rewrite matching) from
 * every recent morning letter so Saturday’s Garfield ban cannot return Tuesday.
 * Prefer collectPastBayExclusion for auto mix — that also covers homepage editions.
 */
export function collectRecentLetterIdentities(
  editions: EmailEditionSnapshot[] | null | undefined,
  at: Date,
): { identities: Set<string>; titles: string[]; letters: EmailEditionSnapshot[] } {
  const letters = findRecentEmailEditions(editions, at);
  const identities = new Set<string>();
  const titles: string[] = [];
  for (const letter of letters) {
    for (const id of collectPriorLetterIdentities(letter)) {
      identities.add(id);
    }
    if (letter.lead?.title) titles.push(letter.lead.title);
    for (const card of letter.around ?? []) {
      if (card.title) titles.push(card.title);
    }
  }
  return { identities, titles, letters };
}

/**
 * Bay/lead identities that sat on the homepage for multiple Detroit days
 * (appeared on 2+ dated editions older than yesterday). Retained for tests /
 * diagnostics; auto mix uses collectPastBayExclusion (any past appearance).
 */
export function collectStaleEditionBayIdentities(
  editions: EditionSnapshot[] | null | undefined,
  at: Date,
): Set<string> {
  const cutoff = addDetroitCalendarDays(emailDetroitDateKey(at), -1);
  const dayCounts = new Map<string, number>();

  for (const edition of editions ?? []) {
    if (edition.date >= cutoff) continue;
    const seenThisDay = new Set<string>();
    const addDayIdentity = (item: { title: string; url?: string | null }) => {
      const url = normalizeLetterUrl(item.url);
      if (url) seenThisDay.add(`url:${url}`);
      const titleKey = `title:${normalizeLetterHeadline(item.title)}`;
      if (titleKey !== "title:") seenThisDay.add(titleKey);
    };
    if (edition.lead) addDayIdentity(edition.lead);
    for (const card of edition.around) addDayIdentity(card);
    for (const id of seenThisDay) {
      dayCounts.set(id, (dayCounts.get(id) ?? 0) + 1);
    }
  }

  const set = new Set<string>();
  for (const [id, days] of dayCounts) {
    if (days >= 2) set.add(id);
  }
  return set;
}

function pushPastBayCard(
  cards: PastBayCard[],
  identities: Set<string>,
  item: { title: string; url?: string | null; dek?: string | null },
  date: string,
  kind: PastBayCard["kind"],
) {
  if (!date || !item.title?.trim()) return;
  addIdentity(identities, item);
  cards.push({
    date,
    kind,
    title: item.title,
    url: item.url ?? null,
    dek: item.dek ?? null,
  });
}

/**
 * Build the auto-mix exclusion corpus from every stored morning letter and
 * homepage edition older than today. Exact URL / normalized-title identity is
 * permanent for the life of the archive; recentCards drives title-rewrite
 * matching inside SAME_STORY_LOOKBACK_DAYS; followUpCards drives entity
 * follow-up matching inside FOLLOWUP_LOOKBACK_DAYS.
 */
export function collectPastBayExclusion(
  email_editions: EmailEditionSnapshot[] | null | undefined,
  editions: EditionSnapshot[] | null | undefined,
  at: Date,
  options: {
    sameStoryLookbackDays?: number;
    followUpLookbackDays?: number;
  } = {},
): PastBayExclusion {
  const today = emailDetroitDateKey(at);
  const lookbackDays = options.sameStoryLookbackDays ?? SAME_STORY_LOOKBACK_DAYS;
  const followUpDays =
    options.followUpLookbackDays ?? FOLLOWUP_LOOKBACK_DAYS;
  const sameStoryOldest = addDetroitCalendarDays(today, -lookbackDays);
  const followUpOldest = addDetroitCalendarDays(today, -followUpDays);
  const identities = new Set<string>();
  const allCards: PastBayCard[] = [];

  for (const letter of email_editions ?? []) {
    if (!letter.date || letter.date >= today) continue;
    if (letter.lead) {
      pushPastBayCard(allCards, identities, letter.lead, letter.date, "letter");
    }
    for (const card of letter.around ?? []) {
      pushPastBayCard(allCards, identities, card, letter.date, "letter");
    }
    // Mailed alerts / tonight / civic / sports heads must not resurface in Around.
    for (const card of letter.alerts ?? []) {
      pushPastBayCard(allCards, identities, card, letter.date, "letter");
    }
    for (const card of letter.tonight ?? []) {
      pushPastBayCard(allCards, identities, card, letter.date, "letter");
    }
    for (const card of letter.civic ?? []) {
      pushPastBayCard(allCards, identities, card, letter.date, "letter");
    }
    for (const card of letter.sports ?? []) {
      pushPastBayCard(allCards, identities, card, letter.date, "letter");
    }
  }

  for (const edition of editions ?? []) {
    if (!edition.date || edition.date >= today) continue;
    if (edition.lead) {
      pushPastBayCard(
        allCards,
        identities,
        edition.lead,
        edition.date,
        "homepage",
      );
    }
    for (const card of edition.around ?? []) {
      pushPastBayCard(
        allCards,
        identities,
        card,
        edition.date,
        "homepage",
      );
    }
  }

  const recentCards = allCards.filter((c) => c.date >= sameStoryOldest);
  const followUpCards = allCards.filter((c) => c.date >= followUpOldest);
  return { identities, recentCards, followUpCards, allCards };
}

/**
 * True when this card already ran (URL / normalized title), is a same-story
 * title rewrite inside SAME_STORY_LOOKBACK_DAYS, or is an entity follow-up of
 * a prior bay/letter card inside FOLLOWUP_LOOKBACK_DAYS.
 */
export function wasExcludedByPastBay(
  item: { title: string; url?: string | null; dek?: string | null },
  corpus: PastBayExclusion,
  followUpIndex?: FollowUpIndex,
): boolean {
  if (wasInPriorLetter(item, corpus.identities)) return true;
  if (!item.title?.trim()) return false;
  for (const prior of corpus.recentCards) {
    if (titlesLikelySameStory(item.title, prior.title)) return true;
  }
  const index =
    followUpIndex ?? buildFollowUpIndex(corpus.followUpCards.map(toStoryText));
  return index.matches(toStoryText(item));
}

function toAroundCard(
  cluster: Parameters<typeof isRecordEagleCluster>[0] & {
    title: string;
    dek: string;
    url: string;
    sources: Array<{ id: string; name: string }>;
  },
): EmailStoryCard {
  return {
    title: sanitizePublicText(cluster.title),
    dek: sanitizePublicText(cluster.dek),
    url: cluster.url,
    sources: cluster.sources.map((s) => s.name),
    paywalled: isRecordEagleCluster(cluster),
  };
}

function toLeadCard(cluster: ClusteredStory): EmailStoryCard {
  const card = toAroundCard(cluster);
  if (cluster.is_original) {
    card.desk_original = true;
    // Staff originals credit desks when present; otherwise leave empty so the
    // letter body does not force a fake outlet line.
    if (!card.sources.length) card.sources = [];
  }
  return card;
}

/**
 * Auto “The one to read”: newest published original that has not already run
 * in any past letter or homepage edition (URL / title / same-story within
 * SAME_STORY_LOOKBACK_DAYS / entity follow-up within FOLLOWUP_LOOKBACK_DAYS).
 * If none qualify, the best unused hard-news wire card — never pad with an
 * already-run original.
 */
export function pickFreshLeadForLetter(
  clusters: ClusteredStory[],
  excluded: Set<string>,
  priorTitles: string[],
  at: Date = new Date(),
  priorFollowUps: StoryText[] | FollowUpIndex = [],
): EmailStoryCard | null {
  const followUps = asFollowUpIndex(priorFollowUps);
  const originals = clusters
    .filter((c) => c.is_original)
    .sort(
      (a, b) =>
        new Date(b.published_at).getTime() - new Date(a.published_at).getTime(),
    );
  for (const original of originals) {
    if (clusterHitsExcluded(original, excluded, priorTitles, followUps)) {
      continue;
    }
    return toLeadCard(original);
  }

  const unusedHard = clusters.filter(
    (c) =>
      !c.is_original &&
      looksLikeHardNews(c) &&
      !clusterHitsExcluded(c, excluded, priorTitles, followUps),
  );
  const ranked = selectAroundTheBay(unusedHard, {
    limit: 1,
    maxPerSource: 1,
    maxSports: 0,
    maxRecordEagle: 1,
    maxHeavyWire: 1,
    maxEyesOnly: 1,
    preferHardNews: true,
    now: at,
  });
  return ranked[0] ? toLeadCard(ranked[0]) : null;
}

function toEventCard(e: EventItem): EmailEventCard {
  const card: EmailEventCard = {
    title: e.title,
    starts_at: e.starts_at,
    place: e.place,
    url: e.url,
  };
  if (e.time_unknown) card.time_unknown = true;
  return card;
}

/**
 * Pick Around-the-bay cards that did not already run.
 * Prefer a full slate; if fewer than the soft minimum are new, return the
 * short fresh list — never pad with already-run heads. Collapse same-story
 * second-desk rewrites (and Boardman sewage pairs) within the slate and
 * against priorTitles (recent archive rewrites) plus entity follow-ups.
 */
export function pickFreshAroundForLetter<
  T extends { title: string; url: string; dek?: string | null },
>(
  candidates: T[],
  prior: Set<string>,
  max = LETTER_AROUND_MAX,
  priorTitles: string[] = [],
  priorFollowUps: StoryText[] | FollowUpIndex = [],
): T[] {
  const followUps = asFollowUpIndex(priorFollowUps);
  const out: T[] = [];
  for (const candidate of candidates) {
    if (wasInPriorLetter(candidate, prior)) continue;
    if (priorTitles.some((t) => titlesLikelySameStory(t, candidate.title))) {
      continue;
    }
    const candidateText = toStoryText(candidate);
    if (followUps.matches(candidateText)) continue;
    if (out.some((picked) => titlesLikelySameStory(picked.title, candidate.title))) {
      continue;
    }
    if (
      out.some((picked) =>
        textsLikelyFollowUp(candidateText, toStoryText(picked)),
      )
    ) {
      continue;
    }
    out.push(candidate);
    if (out.length >= max) break;
  }
  return out;
}

function corpusToPriorBayCards(corpus: PastBayExclusion): PriorBayCards {
  return {
    lead: null,
    around: corpus.recentCards.map((c) => ({
      title: c.title,
      url: c.url,
      dek: c.dek,
    })),
  };
}

function corpusFollowUps(corpus: PastBayExclusion): FollowUpIndex {
  return buildFollowUpIndex(corpus.followUpCards.map(toStoryText));
}

/**
 * Homepage / dated-edition Around the bay: drop every card that already
 * appeared in ANY past morning letter or homepage edition (URL / normalized
 * title), plus same-story second-outlet rewrites inside
 * SAME_STORY_LOOKBACK_DAYS and entity follow-ups inside FOLLOWUP_LOOKBACK_DAYS.
 * A shorter unused mix beats recycling. Staff originals are not passed in
 * (lead is separate). preferHardNews defaults true so unattended pulls put
 * free/RE hard news ahead of soft fillers. Outlet caps (9&10 ≤2, RE ≤2,
 * Eyes Only ≤2) live in selectAroundTheBay.
 */
export function selectFreshAroundTheBay(
  clusters: ClusteredStory[],
  editions: EditionSnapshot[] | null | undefined,
  at: Date,
  options: {
    maxUpNorth?: number;
    preferHardNews?: boolean;
    /** Soft ceiling for returned cards (homepage uses 8–10). */
    limit?: number;
    /** Homepage backfill: keep crime/fire/alert wire out of auto bay. */
    excludeCrimeFire?: boolean;
    /**
     * Extra identities (URL / title) already seeded onto the homepage
     * (e.g. today’s locked morning-letter cards).
     */
    extraExclude?: Set<string>;
    /** Morning-letter archive — required for cross-surface exclusion. */
    email_editions?: EmailEditionSnapshot[] | null;
  } = {},
): ClusteredStory[] {
  const corpus = collectPastBayExclusion(
    options.email_editions,
    editions,
    at,
  );
  const priorCards = corpusToPriorBayCards(corpus);
  const priorFollowUps = corpusFollowUps(corpus);
  const bayExclude = expandExcludedWithClusterMembers(
    corpus.identities,
    clusters,
    priorCards,
    priorFollowUps,
  );
  if (options.extraExclude) {
    for (const id of options.extraExclude) bayExclude.add(id);
  }
  const priorTitles = corpus.recentCards.map((c) => c.title);
  const max = options.limit ?? BAY_AROUND_MAX;

  // Rank unused stories first — do not score a pool dominated by already-run heads.
  const unused = clusters.filter(
    (c) =>
      !c.is_original &&
      !clusterHitsExcluded(c, bayExclude, priorTitles, priorFollowUps),
  );

  const candidates = selectAroundTheBay(unused, {
    limit: BAY_CANDIDATE_POOL,
    maxPerSource: 3,
    maxSports: 4,
    maxRecordEagle: 2,
    maxHeavyWire: 2,
    maxEyesOnly: 2,
    maxUpNorth: options.maxUpNorth ?? 3,
    preferHardNews: options.preferHardNews ?? true,
    excludeCrimeFire: options.excludeCrimeFire ?? false,
    now: at,
  });

  return pickFreshAroundForLetter(
    candidates,
    bayExclude,
    max,
    priorTitles,
    priorFollowUps,
  );
}

/**
 * Public homepage Around the bay (when Desk has not locked a homepage
 * edition override): seed with today’s Desk-locked morning-letter cards
 * (locked Around + locked non-original lead when it differs from the
 * homepage staff lead), then backfill to 8–10 unique hard-news cards.
 */
export function selectHomeAroundTheBay(
  clusters: ClusteredStory[],
  editions: EditionSnapshot[] | null | undefined,
  email_editions: EmailEditionSnapshot[] | null | undefined,
  at: Date,
  options: {
    homepageLeadUrl?: string | null;
    maxUpNorth?: number;
  } = {},
): {
  seeded: Array<{
    title: string;
    dek: string;
    url: string;
    sources: string[];
  }>;
  backfill: ClusteredStory[];
} {
  const today = emailDetroitDateKey(at);
  const letter = (email_editions ?? []).find((e) => e.date === today);
  const seeded: Array<{
    title: string;
    dek: string;
    url: string;
    sources: string[];
  }> = [];
  const seedExclude = new Set<string>();

  const pushSeed = (card: {
    title: string;
    dek?: string;
    url: string;
    sources?: string[];
    desk_original?: boolean;
  }) => {
    if (card.desk_original) return;
    if (!card.url?.trim() || !card.title?.trim()) return;
    if (wasInPriorLetter(card, seedExclude)) return;
    if (
      options.homepageLeadUrl &&
      normalizeLetterUrl(card.url) &&
      normalizeLetterUrl(card.url) ===
        normalizeLetterUrl(options.homepageLeadUrl)
    ) {
      return;
    }
    addIdentity(seedExclude, card);
    seeded.push({
      title: card.title,
      dek: card.dek ?? "",
      url: card.url,
      sources: card.sources ?? [],
    });
  };

  // Locked non-original letter lead first when it is not the homepage lead.
  if (letter?.lead_locked && letter.lead && !letter.lead.desk_original) {
    pushSeed(letter.lead);
  }
  if (letter?.around_locked && Array.isArray(letter.around)) {
    for (const card of letter.around) pushSeed(card);
  }

  const remaining = Math.max(0, HOME_AROUND_TARGET_MAX - seeded.length);
  const backfill =
    remaining > 0
      ? selectFreshAroundTheBay(clusters, editions, at, {
          maxUpNorth: options.maxUpNorth ?? 3,
          preferHardNews: true,
          excludeCrimeFire: true,
          limit: remaining,
          extraExclude: seedExclude,
          email_editions,
        })
      : [];

  return { seeded, backfill };
}

/**
 * After promoting an Around card to lead, fill one unused bay card so the
 * Around slate keeps its prior count. Never invents copy.
 */
export function pickAroundBackfillCard(
  data: AppData,
  around: EmailStoryCard[],
  lead: EmailStoryCard,
  at: Date = new Date(),
): EmailStoryCard | null {
  const clusters = clusterStories(data.stories, data.sources);
  const corpus = collectPastBayExclusion(
    data.email_editions,
    data.editions,
    at,
  );
  const priorCards = corpusToPriorBayCards(corpus);
  const priorFollowUps = corpusFollowUps(corpus);
  priorFollowUps.add(toStoryText(lead));
  for (const card of around) priorFollowUps.add(toStoryText(card));
  const priorExpanded = expandExcludedWithClusterMembers(
    corpus.identities,
    clusters,
    priorCards,
    priorFollowUps,
  );
  const priorTitles = [
    ...corpus.recentCards.map((c) => c.title),
    lead.title,
    ...around.map((c) => c.title),
  ];
  const held = new Set(priorExpanded);
  addIdentity(held, lead);
  for (const card of around) addIdentity(held, card);

  const unused = clusters.filter((c) => {
    if (c.is_original) return false;
    return !clusterHitsExcluded(c, held, priorTitles, priorFollowUps);
  });
  const ranked = selectAroundTheBay(unused, {
    limit: 8,
    maxPerSource: 3,
    maxSports: 0,
    maxRecordEagle: 2,
    maxHeavyWire: 2,
    maxEyesOnly: 2,
    preferHardNews: true,
    now: at,
  });
  const picked = pickFreshAroundForLetter(
    ranked.map(toAroundCard),
    held,
    1,
    priorTitles,
    priorFollowUps,
  );
  return picked[0] ?? null;
}

/**
 * Assemble the morning letter from the same live mix rules as /email preview.
 *
 * Uniqueness (lead / Around / alerts only):
 * - Every past morning letter and homepage edition in the archive — never
 *   recycle a bay or alert card that already ran (URL / title).
 * - Same-story second-outlet rewrites inside SAME_STORY_LOOKBACK_DAYS stay out.
 * - Entity follow-ups (shared project / site / address / dollar cues in
 *   title+dek) inside FOLLOWUP_LOOKBACK_DAYS stay out of auto-pick.
 * - When a prior identity hits a cluster, every member URL/title is excluded
 *   so a second-desk rewrite cannot follow.
 * - Lead (“The one to read”): newest unused original, else best unused hard
 *   news — never an already-run original with an empty fallthrough.
 * - Shorter unused mix beats padding with already-run heads. Hard news first.
 * - Sports / What’s on / On stage / civic stay in their upcoming windows even
 *   when a prior letter already listed the same game, show, or meeting (they
 *   still cannot resurface as Around cards via collectPastBayExclusion).
 *
 * Never invents stories, kickoffs, showtimes, or meetings.
 */
export function buildEmailEditionSnapshot(
  data: AppData,
  at = new Date(),
  options: {
    weather_line?: string | null;
    /** Preserve Desk subject when pull/snapshot rebuilds the letter. */
    subject_override?: string | null;
    /**
     * When set with around_locked, keep Desk’s Around slate instead of
     * auto-picking bay cards. Other sections still rebuild.
     */
    around?: EmailStoryCard[] | null;
    around_locked?: boolean;
    /**
     * When set with lead_locked, keep Desk’s “The one to read” instead of
     * auto-picking. Survives pull/snapshot like subject_override.
     */
    lead?: EmailStoryCard | null;
    lead_locked?: boolean;
  } = {},
): EmailEditionSnapshot {
  const corpus = collectPastBayExclusion(
    data.email_editions,
    data.editions,
    at,
  );
  const clusters = clusterStories(data.stories, data.sources);
  const priorCards = corpusToPriorBayCards(corpus);
  const priorFollowUps = corpusFollowUps(corpus);
  const priorTitles = corpus.recentCards.map((c) => c.title);
  const priorExpanded = expandExcludedWithClusterMembers(
    corpus.identities,
    clusters,
    priorCards,
    priorFollowUps,
  );

  const leadLocked = Boolean(options.lead_locked && options.lead);
  const autoLead = leadLocked
    ? null
    : pickFreshLeadForLetter(
        clusters,
        priorExpanded,
        priorTitles,
        at,
        priorFollowUps,
      );
  const lead: EmailStoryCard | null = leadLocked
    ? options.lead ?? null
    : autoLead;

  // Exclude the chosen lead from Around so “The one to read” is not repeated.
  const aroundExclude = new Set(priorExpanded);
  if (lead) addIdentity(aroundExclude, lead);
  const aroundPriorTitles = lead
    ? [...priorTitles, lead.title]
    : priorTitles;
  // Lead is chosen; fold it into the follow-up index so Around cannot echo it.
  if (lead) priorFollowUps.add(toStoryText(lead));
  const aroundFollowUps = priorFollowUps;

  // Any past letter or homepage appearance blocks everyone — hard news included.
  const unused = clusters.filter((c) => {
    if (c.is_original) return false;
    return !clusterHitsExcluded(
      c,
      aroundExclude,
      aroundPriorTitles,
      aroundFollowUps,
    );
  });
  const aroundClusters = selectAroundTheBay(unused, {
    limit: 24,
    maxPerSource: 3,
    maxSports: 0,
    maxRecordEagle: 2,
    maxHeavyWire: 2,
    maxEyesOnly: 2,
    preferHardNews: true,
    now: at,
  });
  const autoAround = pickFreshAroundForLetter(
    aroundClusters.map(toAroundCard),
    aroundExclude,
    LETTER_AROUND_MAX,
    aroundPriorTitles,
    aroundFollowUps,
  );
  const aroundLocked = Boolean(
    options.around_locked && Array.isArray(options.around),
  );
  const around =
    aroundLocked && Array.isArray(options.around)
      ? options.around.slice(0, LETTER_AROUND_MAX)
      : autoAround;

  const alerts: EmailAlertCard[] = selectAlerts(data.stories, data.sources, {
    limit: 4,
  })
    .map((a) => ({
      title: a.title,
      dek: a.dek,
      url: a.url,
      source_name: a.source_name,
    }))
    .filter((a) => !wasInPriorLetter(a, priorExpanded))
    .slice(0, 2);

  // Same featured pool as /whats-on (timed nights out — not library-first noon).
  // Upcoming listings are not spent news cards: keep sports / events / civic
  // while they are still in window even if a prior letter already showed them.
  // Their identities still feed collectPastBayExclusion so a mailed volleyball
  // head cannot resurface as an Around bay card.
  const tonight = selectTonightEvents(data.events, data.sources, {
    now: at,
    limit: 6,
    horizonDays: 12,
    maxPerSource: 2,
    timedOnly: true,
  })
    .map(toEventCard)
    .slice(0, 3);

  // Live venues only (Opera House, Old Town, Alluvion, …) — never AMC/Bay/State
  // film grids. Same survival rule as sports: keep while still in the window.
  const on_stage = selectOnStageShows(data.shows ?? [], {
    now: at,
    limit: 4,
    horizonDays: 7,
    maxPerSource: 2,
  }).map(showListingToLetterCard);

  const civic = dedupeEvents(data.events)
    .filter((e) => isCivicEvent(e, data.sources))
    .filter((e) => eventInUpcomingWindow(e, at))
    .map(toEventCard)
    .slice(0, 2);

  const weekGames = filterAthleticsSlate(
    selectThisWeekAthletics(data.athletics ?? [], at),
    { includeSurrounding: false },
  );
  const varsity = weekGames.filter((g) => isVarsityGameTitle(g.title));
  const sportsPool = (varsity.length > 0 ? varsity : weekGames).slice(0, 8);
  const sports: EmailSportsCard[] = sportsPool
    .map((g) => {
      const card: EmailSportsCard = {
        title: g.title,
        starts_at: g.starts_at,
        place: g.place,
        url: g.url,
        school: athleticsSchoolLabel(g),
      };
      if (g.time_unknown) card.time_unknown = true;
      return card;
    })
    .slice(0, 4);

  const subject_override =
    typeof options.subject_override === "string" &&
    options.subject_override.trim()
      ? options.subject_override.trim()
      : null;

  return {
    date: emailDetroitDateKey(at),
    captured_at: at.toISOString(),
    lead,
    around,
    alerts,
    tonight,
    civic,
    sports,
    on_stage,
    weather_line: options.weather_line ?? null,
    subject_override,
    lead_locked: leadLocked || undefined,
    around_locked: aroundLocked || undefined,
  };
}
