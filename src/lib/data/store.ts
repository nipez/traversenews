import { cache } from "react";
import { createSeedData } from "@/lib/data/seed";
import { getSiteId, siteOrigin } from "@/lib/sites";
import { getTraverseDataKv, STORE_KEY } from "@/lib/data/kv";
import {
  isBannedOriginalSlug,
  isKilledOriginalSlug,
  scrubAppData,
} from "@/lib/data/scrub";
import { STAFF_PUBLISHED_ORIGINALS, STAFF_UNPUBLISHED_DRAFTS } from "@/lib/data/staff-drafts";
import {
  buildEditionSnapshot,
  detroitDateKey,
  MAX_EDITIONS,
  upsertEdition,
} from "@/lib/editions";
import {
  BAY_AROUND_MAX,
  buildEmailEditionSnapshot,
  emailDetroitDateKey,
  LETTER_AROUND_MAX,
  letterCardIdentity,
  MAX_EMAIL_EDITIONS,
  pickAroundBackfillCard,
  upsertEmailEdition,
} from "@/lib/email-editions";
import { sanitizeStoredAthletics } from "@/lib/athletics";
import {
  normalizeSchoolClosingsInput,
  type SchoolClosingsState,
} from "@/lib/school-closings";
import { eventResultFieldsFromDraft } from "@/lib/event-results";
import { sanitizeStoredSchools } from "@/lib/schools";
import { sanitizeStoredShows } from "@/lib/shows";
import { dedupeEvents, sanitizeStoredEvents } from "@/lib/events";
import {
  DEFAULT_ORIGINAL_BYLINE,
  storyFromPublishedDraft,
  uniqueOriginalSlug,
} from "@/lib/originals";
import {
  emptySectionHeaders,
  withSectionHeaderSeeds,
} from "@/lib/section-headers";
import {
  emptyPageCopy,
  normalizePageCopyInput,
} from "@/lib/page-copy";
import type {
  AppData,
  AthleticsGame,
  EditionSnapshot,
  EditionStoryCard,
  EmailEditionSnapshot,
  EmailLetterSendRecord,
  EmailOneOffSendsRecord,
  EmailStoryCard,
  EventItem,
  EventTip,
  OriginalDraft,
  PageCopy,
  SchoolCalendarItem,
  SectionHeaderId,
  SectionHeaderMeta,
  ShowListing,
  Source,
  Story,
  Subscriber,
  Tip,
} from "@/lib/types";
import { newId } from "@/lib/ids";
import { parseEventStartsAt } from "@/lib/dates";
import { stableEventId } from "@/lib/events";

const globalStore = globalThis as typeof globalThis & {
  __traverseStore?: AppData;
  __traverseSkipPublicSnapshots?: number;
  /** Bumped by resetMemoryStore so React.cache does not keep a stale seed. */
  __traverseStoreEpoch?: number;
};

function storeEpoch(): number {
  return globalStore.__traverseStoreEpoch ?? 0;
}

function bumpStoreEpoch(): void {
  globalStore.__traverseStoreEpoch = storeEpoch() + 1;
}

/**
 * Batch desk/cron writes without rebuilding public snapshots on every
 * intermediate saveStore. Caller must rebuild once afterward.
 */
export async function withSkippedPublicSnapshots<T>(
  fn: () => Promise<T>,
): Promise<T> {
  globalStore.__traverseSkipPublicSnapshots =
    (globalStore.__traverseSkipPublicSnapshots ?? 0) + 1;
  try {
    return await fn();
  } finally {
    globalStore.__traverseSkipPublicSnapshots =
      (globalStore.__traverseSkipPublicSnapshots ?? 1) - 1;
  }
}

function cloneSeed(): AppData {
  return structuredClone(createSeedData());
}

/** Seed catalog once per isolate — normalize used to rebuild it on every KV load. */
let seedCatalog: AppData | null = null;
let seedCatalogSite: string | null = null;
function getSeedCatalog(): AppData {
  const id = getSiteId();
  if (!seedCatalog || seedCatalogSite !== id) {
    seedCatalog = createSeedData();
    seedCatalogSite = id;
  }
  return seedCatalog;
}

export function resetSeedCatalog(): void {
  seedCatalog = null;
  seedCatalogSite = null;
}

function normalizeAppData(data: AppData): { data: AppData; scrubbed: boolean } {
  let trimmedArchives = false;
  if (!Array.isArray(data.editions)) {
    data.editions = [];
  } else if (data.editions.length > MAX_EDITIONS) {
    // Cap grows the follow-up corpus; trim oldest beyond MAX_EDITIONS.
    data.editions = [...data.editions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, MAX_EDITIONS);
    trimmedArchives = true;
  }
  if (!Array.isArray(data.drafts)) {
    data.drafts = [];
  }
  if (!Array.isArray(data.athletics)) {
    data.athletics = [];
  }
  if (!Array.isArray(data.schools)) {
    data.schools = [];
  }
  if (!Array.isArray(data.shows)) {
    data.shows = [];
  }
  if (!Array.isArray(data.email_editions)) {
    data.email_editions = [];
  } else if (data.email_editions.length > MAX_EMAIL_EDITIONS) {
    data.email_editions = [...data.email_editions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, MAX_EMAIL_EDITIONS);
    trimmedArchives = true;
  }
  if (
    !data.email_letter_sends ||
    typeof data.email_letter_sends !== "object" ||
    Array.isArray(data.email_letter_sends)
  ) {
    data.email_letter_sends = {};
  }
  if (
    !data.email_letter_previews ||
    typeof data.email_letter_previews !== "object" ||
    Array.isArray(data.email_letter_previews)
  ) {
    data.email_letter_previews = {};
  }
  if (
    !data.email_one_off_sends ||
    typeof data.email_one_off_sends !== "object" ||
    Array.isArray(data.email_one_off_sends)
  ) {
    data.email_one_off_sends = {};
  }
  if (!Array.isArray(data.subscribers)) {
    data.subscribers = [];
  }
  if (!Array.isArray(data.unsubscribed)) {
    data.unsubscribed = [];
  }
  if (!Array.isArray(data.tips)) {
    data.tips = [];
  }
  if (!Array.isArray(data.event_tips)) {
    data.event_tips = [];
  }
  if (!data.section_headers || typeof data.section_headers !== "object") {
    data.section_headers = withSectionHeaderSeeds(null);
  } else {
    // Preserve Desk clears (null). Only fill missing keys with empty slots.
    data.section_headers = {
      ...emptySectionHeaders(),
      ...data.section_headers,
    };
  }
  if (!data.page_copy || typeof data.page_copy !== "object") {
    data.page_copy = emptyPageCopy();
  }
  if (
    data.school_closings != null &&
    (typeof data.school_closings !== "object" ||
      Array.isArray(data.school_closings) ||
      data.school_closings.v !== 1)
  ) {
    data.school_closings = null;
  }

  let catalogChanged = false;
  const seed = getSeedCatalog();

  // Merge new beats from seed (e.g. Public safety) without dropping Desk order tweaks.
  if (!Array.isArray(data.beats)) {
    data.beats = structuredClone(seed.beats);
    catalogChanged = true;
  } else {
    const beatById = new Map(data.beats.map((b) => [b.id, b]));
    for (const beat of seed.beats) {
      const existing = beatById.get(beat.id);
      if (!existing) {
        data.beats.push(structuredClone(beat));
        catalogChanged = true;
        continue;
      }
      if (
        existing.name !== beat.name ||
        existing.slug !== beat.slug ||
        existing.sort !== beat.sort
      ) {
        existing.name = beat.name;
        existing.slug = beat.slug;
        existing.sort = beat.sort;
        catalogChanged = true;
      }
    }
    data.beats.sort((a, b) => a.sort - b.sort);
  }

  const byId = new Map(data.sources.map((s) => [s.id, s]));
  for (const source of seed.sources) {
    const existing = byId.get(source.id);
    if (!existing) {
      data.sources.push(structuredClone(source));
      catalogChanged = true;
      continue;
    }
    // Keep Desk enable; refresh feed wiring + notes for known catalog rows.
    if (
      existing.feed_url !== source.feed_url ||
      existing.pull_method !== source.pull_method ||
      existing.homepage !== source.homepage ||
      existing.beat_id !== source.beat_id ||
      existing.name !== source.name ||
      existing.notes !== source.notes ||
      (source.calendar_url ?? null) !== (existing.calendar_url ?? null) ||
      (source.calendar_pdf_url ?? null) !== (existing.calendar_pdf_url ?? null) ||
      existing.lane !== source.lane ||
      existing.place !== source.place ||
      existing.weight !== source.weight ||
      existing.paywalled !== source.paywalled ||
      existing.family !== source.family ||
      existing.heavy !== source.heavy
    ) {
      existing.feed_url = source.feed_url;
      existing.pull_method = source.pull_method;
      existing.homepage = source.homepage;
      existing.beat_id = source.beat_id;
      existing.name = source.name;
      existing.notes = source.notes;
      existing.calendar_url = source.calendar_url ?? null;
      existing.calendar_pdf_url = source.calendar_pdf_url ?? null;
      existing.lane = source.lane;
      existing.place = source.place;
      existing.weight = source.weight;
      existing.paywalled = source.paywalled;
      existing.family = source.family;
      existing.heavy = source.heavy;
      catalogChanged = true;
    }
  }

  const { data: scrubbed, changed } = scrubAppData(data);
  return {
    data: scrubbed,
    scrubbed: changed || catalogChanged || trimmedArchives,
  };
}

export function getMemoryStore(): AppData {
  if (!globalStore.__traverseStore) {
    globalStore.__traverseStore = cloneSeed();
  }
  return globalStore.__traverseStore;
}

export function resetMemoryStore(data?: AppData): AppData {
  bumpStoreEpoch();
  if (data) {
    globalStore.__traverseStore = normalizeAppData(structuredClone(data)).data;
  } else {
    globalStore.__traverseStore = cloneSeed();
  }
  return globalStore.__traverseStore;
}

export async function readLocalFileStore(): Promise<AppData | null> {
  if (typeof process === "undefined" || !process.cwd) return null;
  try {
    const { promises: fs } = await import("fs");
    const path = await import("path");
    const file = path.join(process.cwd(), ".data", "store.json");
    const raw = await fs.readFile(file, "utf8");
    return JSON.parse(raw) as AppData;
  } catch {
    return null;
  }
}

export async function writeLocalFileStore(data: AppData): Promise<void> {
  if (typeof process === "undefined" || !process.cwd) return;
  try {
    const { promises: fs } = await import("fs");
    const path = await import("path");
    const dir = path.join(process.cwd(), ".data");
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(
      path.join(dir, "store.json"),
      JSON.stringify(data, null, 2),
      "utf8",
    );
  } catch {
    // Read-only runtimes skip file persistence.
  }
}

async function readKvStore(): Promise<AppData | null> {
  const kv = await getTraverseDataKv();
  if (!kv) return null;
  try {
    const raw = await kv.get(STORE_KEY, "text");
    if (!raw) return null;
    return JSON.parse(raw) as AppData;
  } catch {
    return null;
  }
}

async function writeKvStore(data: AppData): Promise<boolean> {
  const kv = await getTraverseDataKv();
  if (!kv) return false;
  await kv.put(STORE_KEY, JSON.stringify(data));
  return true;
}

/**
 * Load order: Cloudflare KV (Workers) → local `.data/store.json` → in-memory seed.
 * Invented seed journalism is stripped on load; if anything was removed, we persist.
 * Request-memoized via React.cache so Desk pages + chrome share one KV read.
 */
async function loadStoreUncached(): Promise<AppData> {
  const fromKv = await readKvStore();
  if (fromKv) {
    const { data, scrubbed } = normalizeAppData(fromKv);
    globalStore.__traverseStore = data;
    if (scrubbed) await saveStore(data);
    return data;
  }

  const file = await readLocalFileStore();
  if (file) {
    const { data, scrubbed } = normalizeAppData(file);
    globalStore.__traverseStore = data;
    if (scrubbed) await saveStore(data);
    return data;
  }

  return getMemoryStore();
}

const loadStoreCached = cache(async (epoch: number): Promise<AppData> => {
  void epoch;
  return loadStoreUncached();
});

export async function loadStore(): Promise<AppData> {
  return loadStoreCached(storeEpoch());
}

export type SaveStorePublicSnapshots = "all" | "email" | "none";

/**
 * Persist to KV when bound (Workers / wrangler preview). Always update memory.
 * Also writes `.data/store.json` during local Node/`next dev` when possible.
 * After a successful write, rebuilds compact public page snapshots so visitor
 * GETs never re-cluster the full store.
 *
 * `publicSnapshots`:
 * - `"all"` (default) — home + every public surface (includes bay rematch)
 * - `"email"` — morning letter + archive only (subject / weather / send
 *   markers that do not change homepage bay). Skips homepage rematch CPU.
 * - `"none"` — persist app_data only (caller warms snapshots itself, or the
 *   change is not public-facing)
 *
 * Desk letter Around / lead locks use `"all"` so the public homepage bay
 * (which prefers today’s locked letter cards) stays in sync.
 */
export async function saveStore(
  data: AppData,
  options: { publicSnapshots?: SaveStorePublicSnapshots } = {},
): Promise<void> {
  globalStore.__traverseStore = data;
  const wroteKv = await writeKvStore(data);
  if (!wroteKv) {
    await writeLocalFileStore(data);
  } else {
    // Keep a local copy when developing against remote/preview bindings.
    await writeLocalFileStore(data);
  }
  const mode = options.publicSnapshots ?? "all";
  if (mode === "none") return;
  if (globalStore.__traverseSkipPublicSnapshots ?? 0) return;
  try {
    if (mode === "email") {
      const { writeEmailPublicSnapshots } = await import(
        "@/lib/public-snapshots"
      );
      await writeEmailPublicSnapshots(data);
      return;
    }
    const { writeAllPublicSnapshots } = await import("@/lib/public-snapshots");
    await writeAllPublicSnapshots(data);
  } catch {
    // Snapshot rebuild is best-effort — never fail a Desk save over cache.
  }
}

export function supabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

export async function listSources(): Promise<Source[]> {
  const data = await loadStore();
  return data.sources;
}

export async function getSource(id: string): Promise<Source | undefined> {
  const data = await loadStore();
  return data.sources.find((s) => s.id === id);
}

export async function upsertSource(source: Source): Promise<Source> {
  const data = await loadStore();
  const idx = data.sources.findIndex((s) => s.id === source.id);
  if (idx >= 0) data.sources[idx] = source;
  else data.sources.push(source);
  await saveStore(data);
  return source;
}

export async function listStories(): Promise<Story[]> {
  const data = await loadStore();
  return data.stories;
}

export async function getOriginalBySlug(slug: string): Promise<Story | undefined> {
  if (isBannedOriginalSlug(slug) || isKilledOriginalSlug(slug)) return undefined;
  await repairPublishedOriginalStories();
  const data = await loadStore();
  return data.stories.find((s) => s.is_original && s.slug === slug);
}

export async function replacePulledStories(
  keepOriginals: Story[],
  pulled: Story[],
): Promise<void> {
  const data = await loadStore();
  // Live RSS replaces seed "around the bay" placeholders entirely.
  data.stories = [...keepOriginals, ...pulled];
  data.last_pull_at = new Date().toISOString();
  await saveStore(data);
}

/**
 * Replace story rows for specific source_ids only (Facebook alerts import).
 * Keeps originals and wire from every other source.
 */
export async function replaceStoriesForSources(
  stories: Story[],
  sourceIds: string[],
): Promise<void> {
  const data = await loadStore();
  const targets = new Set(sourceIds);
  const kept = data.stories.filter((s) => !targets.has(s.source_id));
  const incoming = new Map<string, Story>();
  for (const story of stories) {
    if (!targets.has(story.source_id)) continue;
    if (story.is_original) continue;
    incoming.set(story.id, story);
  }
  data.stories = [...kept, ...incoming.values()];
  data.last_pull_at = new Date().toISOString();
  await saveStore(data);
}

export async function replacePulledEvents(
  events: EventItem[],
  pulledSourceIds?: string[],
): Promise<void> {
  const data = await loadStore();
  const sourceIds = new Set(
    pulledSourceIds && pulledSourceIds.length > 0
      ? pulledSourceIds
      : events.map((e) => e.source_id),
  );
  // Drop prior rows from sources we just pulled so random-id dupes cannot pile up.
  const kept = data.events.filter((e) => !sourceIds.has(e.source_id));
  const incoming = new Map<string, EventItem>();
  for (const event of events) {
    incoming.set(event.id, event);
  }
  data.events = sanitizeStoredEvents(
    dedupeEvents([...kept, ...incoming.values()]),
  ).events;
  await saveStore(data);
}

/**
 * Replace athletics games for the given sources (or all incoming source ids).
 * Never writes into `events` — HS calendars stay on `athletics` only.
 */
export async function replaceAthleticsGames(
  games: AthleticsGame[],
  pulledSourceIds?: string[],
): Promise<void> {
  const data = await loadStore();
  if (!Array.isArray(data.athletics)) data.athletics = [];
  const sourceIds = new Set(
    pulledSourceIds && pulledSourceIds.length > 0
      ? pulledSourceIds
      : games.map((g) => g.source_id),
  );
  const kept = data.athletics.filter((g) => !sourceIds.has(g.source_id));
  const incoming = new Map<string, AthleticsGame>();
  for (const game of games) {
    incoming.set(game.id, game);
  }
  data.athletics = sanitizeStoredAthletics([
    ...kept,
    ...incoming.values(),
  ]).games;
  await saveStore(data);
}

/**
 * Replace district school-calendar rows for the given sources.
 * Never writes into `events`.
 */
export async function replaceSchoolCalendarItems(
  items: SchoolCalendarItem[],
  pulledSourceIds?: string[],
): Promise<void> {
  const data = await loadStore();
  if (!Array.isArray(data.schools)) data.schools = [];
  const sourceIds = new Set(
    pulledSourceIds && pulledSourceIds.length > 0
      ? pulledSourceIds
      : items.map((g) => g.source_id),
  );
  const kept = data.schools.filter((g) => !sourceIds.has(g.source_id));
  const incoming = new Map<string, SchoolCalendarItem>();
  for (const item of items) {
    incoming.set(item.id, item);
  }
  data.schools = sanitizeStoredSchools([
    ...kept,
    ...incoming.values(),
  ]).items;
  await saveStore(data);
}

/**
 * Replace movie/theatre listings for the given sources.
 * Never writes into `events` — Shows stay on AppData.shows only.
 */
export async function replaceShowListings(
  listings: ShowListing[],
  pulledSourceIds?: string[],
): Promise<void> {
  const data = await loadStore();
  if (!Array.isArray(data.shows)) data.shows = [];
  const sourceIds = new Set(
    pulledSourceIds && pulledSourceIds.length > 0
      ? pulledSourceIds
      : listings.map((s) => s.source_id),
  );
  const kept = data.shows.filter((s) => !sourceIds.has(s.source_id));
  const incoming = new Map<string, ShowListing>();
  for (const item of listings) {
    incoming.set(item.id, item);
  }
  data.shows = sanitizeStoredShows([...kept, ...incoming.values()]).shows;
  await saveStore(data);
}

export async function listEvents(): Promise<EventItem[]> {
  const data = await loadStore();
  return data.events;
}

export async function addSubscriber(email: string): Promise<Subscriber> {
  const data = await loadStore();
  const normalized = email.trim().toLowerCase();
  const existing = data.subscribers.find((s) => s.email === normalized);
  if (existing) {
    // Never leave the same address on both lists.
    const stillUnsub = (data.unsubscribed ?? []).some(
      (s) => s.email === normalized,
    );
    if (stillUnsub) {
      data.unsubscribed = (data.unsubscribed ?? []).filter(
        (s) => s.email !== normalized,
      );
      await saveStore(data);
    }
    return existing;
  }

  // Re-subscribe: leave Unsubscribed, join Active with a fresh created_at.
  data.unsubscribed = (data.unsubscribed ?? []).filter(
    (s) => s.email !== normalized,
  );
  const row: Subscriber = {
    email: normalized,
    created_at: new Date().toISOString(),
  };
  data.subscribers.push(row);
  await saveStore(data);
  return row;
}

/**
 * Move an address from Active (`subscribers`) to `unsubscribed`.
 * Idempotent if already unsubscribed. Does not invent rows for unknown emails.
 */
export async function removeSubscriber(
  email: string,
): Promise<{ email: string; moved: boolean; already: boolean }> {
  const data = await loadStore();
  const normalized = email.trim().toLowerCase();
  const active = data.subscribers.find((s) => s.email === normalized);
  const alreadyRow = (data.unsubscribed ?? []).find(
    (s) => s.email === normalized,
  );

  if (!active) {
    if (alreadyRow) {
      return { email: normalized, moved: false, already: true };
    }
    return { email: normalized, moved: false, already: false };
  }

  data.subscribers = data.subscribers.filter((s) => s.email !== normalized);
  if (!alreadyRow) {
    data.unsubscribed = [
      ...(data.unsubscribed ?? []),
      {
        email: normalized,
        unsubscribed_at: new Date().toISOString(),
        created_at: active.created_at,
      },
    ];
  }
  await saveStore(data);
  return { email: normalized, moved: true, already: false };
}

const TIPS_SOFT_CAP = 200;

export async function addTip(input: {
  body: string;
  name?: string | null;
  email?: string | null;
  url?: string | null;
}): Promise<Tip> {
  const data = await loadStore();
  const body = input.body.replace(/\s+/g, " ").trim();
  const row: Tip = {
    id: newId("tip"),
    body,
    name: input.name?.trim() || null,
    email: input.email?.trim().toLowerCase() || null,
    url: input.url?.trim() || null,
    created_at: new Date().toISOString(),
  };
  data.tips = [row, ...data.tips].slice(0, TIPS_SOFT_CAP);
  await saveStore(data);
  return row;
}

export async function listTips(): Promise<Tip[]> {
  const data = await loadStore();
  return [...data.tips].sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

const EVENT_TIPS_SOFT_CAP = 200;
export const READER_EVENTS_SOURCE_ID = "src_reader_events";

export async function addEventTip(input: {
  title: string;
  date: string;
  time?: string | null;
  place?: string | null;
  url?: string | null;
  note?: string | null;
  name?: string | null;
  email?: string | null;
}): Promise<EventTip> {
  const data = await loadStore();
  const row: EventTip = {
    id: newId("etip"),
    title: input.title.trim(),
    date: input.date.trim(),
    time: input.time?.trim() || null,
    place: input.place?.trim() || null,
    url: input.url?.trim() || null,
    note: input.note?.trim() || null,
    name: input.name?.trim() || null,
    email: input.email?.trim().toLowerCase() || null,
    created_at: new Date().toISOString(),
    status: "pending",
    event_id: null,
  };
  data.event_tips = [row, ...(data.event_tips ?? [])].slice(
    0,
    EVENT_TIPS_SOFT_CAP,
  );
  await saveStore(data);
  return row;
}

export async function listEventTips(): Promise<EventTip[]> {
  const data = await loadStore();
  return [...(data.event_tips ?? [])].sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

/** Merge one EventItem without wiping other rows for that source. */
export async function upsertEvent(event: EventItem): Promise<void> {
  const data = await loadStore();
  const next = data.events.filter((e) => e.id !== event.id);
  next.push(event);
  data.events = sanitizeStoredEvents(dedupeEvents(next)).events;
  await saveStore(data);
}

/**
 * Confirm a pending reader event tip into public `events` (src_reader_events).
 * Does not invent a clock — date-only → time_unknown.
 */
export async function confirmEventTip(
  id: string,
): Promise<{ tip: EventTip; event: EventItem }> {
  const data = await loadStore();
  const tip = (data.event_tips ?? []).find((t) => t.id === id);
  if (!tip) throw new Error("Tip not found");
  if (tip.status === "dismissed") throw new Error("Tip was dismissed");
  if (tip.status === "confirmed" && tip.event_id) {
    const existing = data.events.find((e) => e.id === tip.event_id);
    if (existing) return { tip, event: existing };
  }

  const timeUnknown = !tip.time;
  const startsRaw = tip.time
    ? `${tip.date}T${tip.time}`
    : tip.date;
  const starts = parseEventStartsAt(startsRaw);
  if (!starts) throw new Error("Invalid date/time on tip");

  const uid = tip.url
    ? `${tip.url}|${starts.toISOString()}`
    : `${tip.title}|${starts.toISOString()}|${tip.id}`;
  const event: EventItem = {
    id: stableEventId(READER_EVENTS_SOURCE_ID, uid),
    title: tip.title,
    starts_at: starts.toISOString(),
    place: tip.place?.trim() || "",
    url: tip.url,
    source_id: READER_EVENTS_SOURCE_ID,
  };
  if (timeUnknown) event.time_unknown = true;

  tip.status = "confirmed";
  tip.event_id = event.id;
  data.event_tips = data.event_tips.map((t) => (t.id === id ? tip : t));

  const next = data.events.filter((e) => e.id !== event.id);
  next.push(event);
  data.events = sanitizeStoredEvents(dedupeEvents(next)).events;
  await saveStore(data);
  return { tip, event };
}

export async function dismissEventTip(id: string): Promise<EventTip> {
  const data = await loadStore();
  const tip = (data.event_tips ?? []).find((t) => t.id === id);
  if (!tip) throw new Error("Tip not found");
  tip.status = "dismissed";
  data.event_tips = data.event_tips.map((t) => (t.id === id ? tip : t));
  await saveStore(data);
  return tip;
}

export async function getBeats() {
  const data = await loadStore();
  return data.beats;
}

export async function getAppData(): Promise<AppData> {
  return loadStore();
}

/** Update one section photo header pointer and rebuild public snapshots. */
export async function setSectionHeader(
  id: SectionHeaderId,
  meta: SectionHeaderMeta | null,
): Promise<AppData> {
  const data = await loadStore();
  data.section_headers = {
    ...emptySectionHeaders(),
    ...(data.section_headers ?? {}),
  };
  data.section_headers[id] = meta;
  await saveStore(data);
  return data;
}

/** Save Desk page copy (Events dek, About) and rebuild public snapshots. */
export async function setPageCopy(
  input: Partial<PageCopy>,
): Promise<AppData> {
  const data = await loadStore();
  data.page_copy = normalizePageCopyInput(input, data.page_copy);
  await saveStore(data);
  return data;
}

/**
 * Desk: replace today’s school closings list (or clear to “checked, none”).
 * Always stamps Detroit date + checked_at so stale rows never linger as live.
 */
export async function setSchoolClosings(
  input: unknown,
  at = new Date(),
): Promise<SchoolClosingsState> {
  const data = await loadStore();
  const next = normalizeSchoolClosingsInput(input, at);
  data.school_closings = next;
  await saveStore(data);
  return next;
}

export async function listEditions(): Promise<EditionSnapshot[]> {
  const data = await loadStore();
  return [...data.editions].sort((a, b) => b.date.localeCompare(a.date));
}

export async function getEdition(date: string): Promise<EditionSnapshot | undefined> {
  const data = await loadStore();
  return data.editions.find((e) => e.date === date);
}

/** Snapshot today's clustered homepage into the edition archive (upsert by Detroit date).
 * Preserves a Desk-locked Around slate when the prior row for this Detroit date
 * already had one (same survival rule as the morning-letter lock).
 */
export async function snapshotTodaysEdition(at = new Date()): Promise<EditionSnapshot> {
  const data = await loadStore();
  const todayKey = detroitDateKey(at);
  const prior = data.editions.find((e) => e.date === todayKey);
  const aroundLocked = Boolean(
    prior?.around_locked && Array.isArray(prior.around),
  );
  const snapshot = buildEditionSnapshot(data, at, {
    around: aroundLocked ? prior!.around : null,
    around_locked: aroundLocked,
  });
  data.editions = upsertEdition(data.editions, snapshot);
  await saveStore(data);
  return snapshot;
}

/**
 * Save or clear today’s Desk Around slate on the homepage editions row.
 * Passing around locks the mix for the public homepage / dated edition / pull
 * until cleared. null clears the lock and rebuilds Around from the live
 * hard-news mixer. Does not touch the morning-letter email_editions lock.
 */
export async function setEditionAround(
  around: EditionStoryCard[] | null,
  at = new Date(),
): Promise<EditionSnapshot> {
  const todayKey = detroitDateKey(at);
  let edition = await getEdition(todayKey);
  if (!edition) {
    edition = await snapshotTodaysEdition(at);
  }

  if (around === null) {
    const data = await loadStore();
    const rebuilt = buildEditionSnapshot(data, at, {
      around_locked: false,
    });
    data.editions = upsertEdition(data.editions, rebuilt);
    await saveStore(data);
    return rebuilt;
  }

  const next: EditionSnapshot = {
    ...edition,
    around: around.slice(0, BAY_AROUND_MAX),
    around_locked: true,
  };
  const data = await loadStore();
  data.editions = upsertEdition(data.editions, next);
  await saveStore(data);
  return next;
}

export async function listEmailEditions(): Promise<EmailEditionSnapshot[]> {
  const data = await loadStore();
  return [...(data.email_editions ?? [])].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
}

export async function getEmailEdition(
  date: string,
): Promise<EmailEditionSnapshot | undefined> {
  const data = await loadStore();
  return (data.email_editions ?? []).find((e) => e.date === date);
}

/**
 * Capture / replace today's morning-email letter from the live mix.
 * Does not send mail. Freezes today’s weather line when the cache is warm
 * (or after a best-effort NWS refresh). Preserves a Desk subject_override,
 * a Desk-locked lead, and a Desk-locked Around slate when the prior row for
 * this Detroit date already had them.
 */
export async function snapshotTodaysEmailEdition(
  at = new Date(),
): Promise<EmailEditionSnapshot> {
  const data = await loadStore();
  if (!Array.isArray(data.email_editions)) data.email_editions = [];
  const todayKey = emailDetroitDateKey(at);
  const prior = data.email_editions.find((e) => e.date === todayKey);
  const priorOverride =
    typeof prior?.subject_override === "string" &&
    prior.subject_override.trim()
      ? prior.subject_override.trim()
      : null;
  // Same survival rule as subject_override: a Desk lock sticks across pull /
  // snapshot even when Around is intentionally empty. Require an array, not
  // a truthy length — length checks used to drop empty locked slates.
  const aroundLocked = Boolean(
    prior?.around_locked && Array.isArray(prior.around),
  );
  const leadLocked = Boolean(prior?.lead_locked && prior.lead);
  let weather_line: string | null = null;
  try {
    const { getOrRefreshWeatherSnapshot } = await import("@/lib/weather");
    const weather = await getOrRefreshWeatherSnapshot(at);
    weather_line = weather?.line ?? null;
  } catch {
    weather_line = null;
  }
  const snapshot = buildEmailEditionSnapshot(data, at, {
    weather_line,
    subject_override: priorOverride,
    around: aroundLocked ? prior!.around : null,
    around_locked: aroundLocked,
    lead: leadLocked ? prior!.lead : null,
    lead_locked: leadLocked,
  });
  data.email_editions = upsertEmailEdition(data.email_editions, snapshot);
  // Locked letter lead/Around feed the public homepage bay — rematch home
  // when a lock is in play so pull/snapshot keeps the main column in sync.
  const rematchHome = Boolean(
    (aroundLocked && Array.isArray(snapshot.around)) ||
      (leadLocked && snapshot.lead),
  );
  await saveStore(data, {
    publicSnapshots: rematchHome ? "all" : "email",
  });
  return snapshot;
}

/**
 * Save or clear today’s Desk subject override on the email_editions row.
 * Empty / null clears (falls back to buildMorningLetterSubject). Creates
 * today’s snapshot first when none is captured yet.
 */
export async function setEmailEditionSubjectOverride(
  subject_override: string | null,
  at = new Date(),
): Promise<EmailEditionSnapshot> {
  const trimmed =
    typeof subject_override === "string" ? subject_override.trim() : "";
  const nextOverride = trimmed || null;
  const todayKey = emailDetroitDateKey(at);
  let edition = await getEmailEdition(todayKey);
  if (!edition) {
    edition = await snapshotTodaysEmailEdition(at);
  }
  const next: EmailEditionSnapshot = {
    ...edition,
    subject_override: nextOverride,
  };
  const data = await loadStore();
  if (!Array.isArray(data.email_editions)) data.email_editions = [];
  data.email_editions = upsertEmailEdition(data.email_editions, next);
  await saveStore(data, { publicSnapshots: "email" });
  return next;
}

/**
 * Save or clear today’s Desk Around slate on the email_editions row.
 * Passing around locks the mix for preview / send / pull until cleared.
 * null clears the lock and rebuilds Around from the live mixer while keeping
 * subject_override and lead_locked. Does not send mail.
 */
export async function setEmailEditionAround(
  around: EmailStoryCard[] | null,
  at = new Date(),
): Promise<EmailEditionSnapshot> {
  const todayKey = emailDetroitDateKey(at);
  let edition = await getEmailEdition(todayKey);
  if (!edition) {
    edition = await snapshotTodaysEmailEdition(at);
  }

  const priorOverride =
    typeof edition.subject_override === "string" &&
    edition.subject_override.trim()
      ? edition.subject_override.trim()
      : null;
  const leadLocked = Boolean(edition.lead_locked && edition.lead);

  if (around === null) {
    const data = await loadStore();
    if (!Array.isArray(data.email_editions)) data.email_editions = [];
    const rebuilt = buildEmailEditionSnapshot(data, at, {
      weather_line: edition.weather_line ?? null,
      subject_override: priorOverride,
      around_locked: false,
      lead: leadLocked ? edition.lead : null,
      lead_locked: leadLocked,
    });
    // Keep non-story sections Nick may already have from the prior capture
    // when weather was frozen — rebuild refreshes alerts/tonight/civic/sports
    // from live data (same as a normal snapshot without lock).
    data.email_editions = upsertEmailEdition(data.email_editions, rebuilt);
    // Clearing the letter Around lock rebuilds homepage from the auto mixer.
    await saveStore(data, { publicSnapshots: "all" });
    return rebuilt;
  }

  const next: EmailEditionSnapshot = {
    ...edition,
    around: around.slice(0, LETTER_AROUND_MAX),
    around_locked: true,
    subject_override: priorOverride,
    lead_locked: leadLocked || undefined,
    lead: leadLocked ? edition.lead : edition.lead,
  };
  const data = await loadStore();
  if (!Array.isArray(data.email_editions)) data.email_editions = [];
  data.email_editions = upsertEmailEdition(data.email_editions, next);
  // Locked letter Around seeds the public homepage bay.
  await saveStore(data, { publicSnapshots: "all" });
  return next;
}

/**
 * Save or clear today’s Desk “The one to read” lead on the email_editions row.
 * Passing a card locks the lead across pull/snapshot like subject_override.
 * null clears the lock and rebuilds the auto lead (preserves Around lock +
 * subject_override). When the chosen card is already on Around, it is removed
 * and Around is backfilled so the slate keeps its count; an existing Around
 * lock stays locked.
 */
export async function setEmailEditionLead(
  lead: EmailStoryCard | null,
  at = new Date(),
): Promise<EmailEditionSnapshot> {
  const todayKey = emailDetroitDateKey(at);
  let edition = await getEmailEdition(todayKey);
  if (!edition) {
    edition = await snapshotTodaysEmailEdition(at);
  }

  const priorOverride =
    typeof edition.subject_override === "string" &&
    edition.subject_override.trim()
      ? edition.subject_override.trim()
      : null;
  const aroundLocked = Boolean(
    edition.around_locked && Array.isArray(edition.around),
  );

  if (lead === null) {
    const data = await loadStore();
    if (!Array.isArray(data.email_editions)) data.email_editions = [];
    const rebuilt = buildEmailEditionSnapshot(data, at, {
      weather_line: edition.weather_line ?? null,
      subject_override: priorOverride,
      around: aroundLocked ? edition.around : null,
      around_locked: aroundLocked,
      lead_locked: false,
    });
    data.email_editions = upsertEmailEdition(data.email_editions, rebuilt);
    // Clearing the letter lead lock may drop a seeded homepage bay card.
    await saveStore(data, { publicSnapshots: "all" });
    return rebuilt;
  }

  const leadId = letterCardIdentity(lead);
  let around = [...(edition.around ?? [])];
  const priorAroundCount = around.length;
  const promotedFromAround = around.some(
    (c) => letterCardIdentity(c) === leadId,
  );
  if (promotedFromAround) {
    around = around.filter((c) => letterCardIdentity(c) !== leadId);
    const data = await loadStore();
    const target = Math.min(LETTER_AROUND_MAX, priorAroundCount);
    if (around.length < target) {
      const fill = pickAroundBackfillCard(data, around, lead, at);
      if (fill) around.push(fill);
    }
  }

  const next: EmailEditionSnapshot = {
    ...edition,
    lead,
    lead_locked: true,
    around: promotedFromAround || aroundLocked ? around : edition.around,
    around_locked: aroundLocked || undefined,
    subject_override: priorOverride,
  };
  const data = await loadStore();
  if (!Array.isArray(data.email_editions)) data.email_editions = [];
  data.email_editions = upsertEmailEdition(data.email_editions, next);
  // Locked non-original letter lead can seed the public homepage bay.
  await saveStore(data, { publicSnapshots: "all" });
  return next;
}

/**
 * Freeze today’s weather onto an already-captured letter if missing.
 * Used at send time so the archive matches what went out. Does not rebuild
 * story selection.
 */
export async function ensureEmailEditionWeatherLine(
  edition: EmailEditionSnapshot,
  at = new Date(),
): Promise<EmailEditionSnapshot> {
  if (edition.weather_line) return edition;
  let weather_line: string | null = null;
  try {
    const { getOrRefreshWeatherSnapshot } = await import("@/lib/weather");
    const weather = await getOrRefreshWeatherSnapshot(at);
    weather_line = weather?.line ?? null;
  } catch {
    return edition;
  }
  if (!weather_line) return edition;

  const next: EmailEditionSnapshot = { ...edition, weather_line };
  const data = await loadStore();
  if (!Array.isArray(data.email_editions)) data.email_editions = [];
  data.email_editions = upsertEmailEdition(data.email_editions, next);
  await saveStore(data, { publicSnapshots: "email" });
  return next;
}

/** Cheap read: dedicated KV key first, then app_data.email_letter_sends. */
export async function getEmailLetterSend(
  date: string,
): Promise<EmailLetterSendRecord | null> {
  const kv = await getTraverseDataKv();
  if (kv) {
    const { morningLetterSentKvKey } = await import("@/lib/email-letter");
    const raw = await kv.get(morningLetterSentKvKey(date));
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as EmailLetterSendRecord;
        if (parsed && typeof parsed.sent_at === "string") return parsed;
      } catch {
        return { sent_at: raw };
      }
    }
  }

  const data = await loadStore();
  const record = data.email_letter_sends?.[date];
  return record && typeof record.sent_at === "string" ? record : null;
}

/** Mark a Detroit date as sent (KV mirror + app_data). */
export async function markEmailLetterSent(
  date: string,
  record: EmailLetterSendRecord,
): Promise<void> {
  const kv = await getTraverseDataKv();
  if (kv) {
    const { morningLetterSentKvKey } = await import("@/lib/email-letter");
    await kv.put(
      morningLetterSentKvKey(date),
      JSON.stringify({ date, ...record }),
    );
  }

  const data = await loadStore();
  data.email_letter_sends = {
    ...(data.email_letter_sends ?? {}),
    [date]: record,
  };
  // Send marker is letter-only — do not rematch the homepage bay.
  await saveStore(data, { publicSnapshots: "email" });
}

/** Cheap read: Nick-only preview key (does not imply public send). */
export async function getEmailLetterPreview(
  date: string,
): Promise<EmailLetterSendRecord | null> {
  const kv = await getTraverseDataKv();
  if (kv) {
    const { morningLetterPreviewKvKey } = await import("@/lib/email-letter");
    const raw = await kv.get(morningLetterPreviewKvKey(date));
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as EmailLetterSendRecord;
        if (parsed && typeof parsed.sent_at === "string") return parsed;
      } catch {
        return { sent_at: raw };
      }
    }
  }

  const data = await loadStore();
  const record = data.email_letter_previews?.[date];
  return record && typeof record.sent_at === "string" ? record : null;
}

/**
 * Mark a Detroit date as previewed to Nick only.
 * Must not touch morning_letter_sent / email_letter_sends.
 */
export async function markEmailLetterPreviewed(
  date: string,
  record: EmailLetterSendRecord,
): Promise<void> {
  const kv = await getTraverseDataKv();
  if (kv) {
    const { morningLetterPreviewKvKey } = await import("@/lib/email-letter");
    await kv.put(
      morningLetterPreviewKvKey(date),
      JSON.stringify({ date, ...record }),
    );
  }

  const data = await loadStore();
  data.email_letter_previews = {
    ...(data.email_letter_previews ?? {}),
    [date]: record,
  };
  await saveStore(data, { publicSnapshots: "email" });
}

/**
 * Clear Nick-only preview idempotency for a Detroit date.
 * Used when Desk locks lead/Around after a stale auto-mix preview so a normal
 * Preview (without force) can mail the locked mix. Does not touch live send.
 */
export async function clearEmailLetterPreview(date: string): Promise<void> {
  const kv = await getTraverseDataKv();
  if (kv?.delete) {
    const { morningLetterPreviewKvKey } = await import("@/lib/email-letter");
    await kv.delete(morningLetterPreviewKvKey(date));
  }

  const data = await loadStore();
  if (!data.email_letter_previews?.[date]) return;
  const next = { ...(data.email_letter_previews ?? {}) };
  delete next[date];
  data.email_letter_previews = next;
  // Preview marker is not public — skip snapshot rebuild entirely.
  await saveStore(data, { publicSnapshots: "none" });
}

function morningLetterOneOffKvKey(date: string): string {
  return `morning_letter_oneoff:${date}`;
}

function normalizeOneOffEmails(raw: unknown): string[] {
  if (!raw || typeof raw !== "object") return [];
  const emails = (raw as EmailOneOffSendsRecord).emails;
  if (!Array.isArray(emails)) return [];
  return [
    ...new Set(
      emails
        .filter((e): e is string => typeof e === "string")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

export async function getEmailOneOffSends(date: string): Promise<string[]> {
  const kv = await getTraverseDataKv();
  if (kv) {
    const raw = await kv.get(morningLetterOneOffKvKey(date));
    if (raw) {
      try {
        return normalizeOneOffEmails(JSON.parse(raw));
      } catch {
        return [];
      }
    }
  }
  const data = await loadStore();
  return normalizeOneOffEmails(data.email_one_off_sends?.[date]);
}

export async function markEmailOneOffSent(
  date: string,
  email: string,
): Promise<string[]> {
  const next = email.trim().toLowerCase();
  if (!next) return getEmailOneOffSends(date);
  const emails = [...new Set([...(await getEmailOneOffSends(date)), next])];
  const rec: EmailOneOffSendsRecord = {
    emails,
    updated_at: new Date().toISOString(),
  };
  const kv = await getTraverseDataKv();
  if (kv) {
    await kv.put(
      morningLetterOneOffKvKey(date),
      JSON.stringify({ date, ...rec }),
    );
  }
  const data = await loadStore();
  data.email_one_off_sends = { ...(data.email_one_off_sends ?? {}), [date]: rec };
  await saveStore(data, { publicSnapshots: "none" });
  return emails;
}

/**
 * Ensure staff-only drafts exist without clobbering a published original.
 * Uses upsertDraft (KV on Workers). Never downgrades published → draft.
 */
export async function ensureStaffUnpublishedDrafts(): Promise<void> {
  const data = await loadStore();
  const byId = new Map(data.drafts.map((d) => [d.id, d]));
  const bySlug = new Map(
    data.drafts.filter((d) => d.slug).map((d) => [d.slug as string, d]),
  );

  for (const staff of STAFF_UNPUBLISHED_DRAFTS) {
    const existing =
      byId.get(staff.id) ||
      (staff.slug ? bySlug.get(staff.slug) : undefined);

    // Already present — leave Nick's Desk edits / publish state alone.
    if (existing?.id === staff.id) continue;
    // Published under another id for the same slug — do not replace with a draft.
    if (existing?.status === "published") continue;

    if (existing && existing.id !== staff.id) {
      data.drafts = data.drafts.filter((d) => d.id !== existing.id);
      await saveStore(data);
    }

    await upsertDraft({
      ...staff,
      status: "draft",
      published_story_id: null,
      published_at: null,
    });
  }

  await ensurePublishedStaffOriginals();
  await repairPublishedOriginalStories();
}

/**
 * Staff originals Nick already published. Never call publishDraft to upgrade a
 * draft/unpublished row — Desk unpublish must stick (DeskChrome prefetches
 * /desk/originals → listDrafts → ensure, which used to republish within ~60s).
 * Only repair a missing is_original Story when status is already published.
 */
export async function ensurePublishedStaffOriginals(): Promise<void> {
  for (const staff of STAFF_PUBLISHED_ORIGINALS) {
    const data = await loadStore();
    const existing = data.drafts.find((d) => d.id === staff.id);
    const slug = staff.slug?.trim();
    if (!slug || isBannedOriginalSlug(slug) || isKilledOriginalSlug(slug)) {
      continue;
    }

    // Missing or unpublished — leave alone. Never re-seed / auto-publish.
    if (!existing || existing.status !== "published") continue;

    const hasStory = data.stories.some(
      (s) =>
        s.is_original &&
        (s.slug === slug ||
          s.id === staff.published_story_id ||
          (existing.published_story_id != null &&
            s.id === existing.published_story_id)),
    );
    if (hasStory) continue;

    // Draft is already published but Story row is missing — repair only.
    await publishDraft(staff.id);
  }
}

/** If a draft is published but its is_original Story is missing, recreate it. */
export async function repairPublishedOriginalStories(): Promise<void> {
  const data = await loadStore();
  let changed = false;

  for (let i = 0; i < data.drafts.length; i++) {
    const draft = data.drafts[i];
    if (draft.status !== "published") continue;
    const slug = draft.slug?.trim();
    if (!slug || isBannedOriginalSlug(slug) || isKilledOriginalSlug(slug)) {
      continue;
    }

    const hasStory = data.stories.some(
      (s) =>
        s.is_original &&
        (s.slug === slug ||
          (draft.published_story_id != null && s.id === draft.published_story_id)),
    );
    if (hasStory) continue;

    const story = storyFromPublishedDraft(draft, slug, siteOrigin());
    draft.published_story_id = story.id;
    data.drafts[i] = { ...draft };
    data.stories.push(story);
    changed = true;
  }

  if (changed) await saveStore(data);
}

export async function listDrafts(): Promise<OriginalDraft[]> {
  await ensureStaffUnpublishedDrafts();
  const data = await loadStore();
  return [...data.drafts].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export async function getDraft(id: string): Promise<OriginalDraft | undefined> {
  await ensureStaffUnpublishedDrafts();
  const data = await loadStore();
  return data.drafts.find((d) => d.id === id);
}

export async function upsertDraft(draft: OriginalDraft): Promise<OriginalDraft> {
  const data = await loadStore();
  const imageUrl = draft.image_url?.trim() || null;
  const eventFields = eventResultFieldsFromDraft(draft);
  const next: OriginalDraft = {
    ...draft,
    title: draft.title.trim(),
    dek: draft.dek.trim(),
    body: draft.body,
    byline: draft.byline.trim() || DEFAULT_ORIGINAL_BYLINE,
    section: draft.section?.trim() || null,
    image_url: imageUrl,
    image_credit: imageUrl ? draft.image_credit?.trim() || null : null,
    image_caption: imageUrl ? draft.image_caption?.trim() || null : null,
    source_urls: draft.source_urls.map((u) => u.trim()).filter(Boolean),
    event_result: eventFields.event_result,
    event_name: eventFields.event_name,
    updated_at: new Date().toISOString(),
  };

  // Keep the public story in sync when this draft is already published.
  if (next.status === "published") {
    const slug = uniqueOriginalSlug(
      next.title,
      data.stories,
      next.slug,
      next.published_story_id,
    );
    next.slug = slug;
    const story = storyFromPublishedDraft(next, slug, siteOrigin());
    next.published_story_id = story.id;
    const sIdx = data.stories.findIndex((s) => s.id === story.id);
    if (sIdx >= 0) data.stories[sIdx] = story;
    else data.stories.push(story);
  }

  const idx = data.drafts.findIndex((d) => d.id === next.id);
  if (idx >= 0) data.drafts[idx] = next;
  else data.drafts.push(next);

  await saveStore(data);
  return next;
}

export async function deleteDraft(id: string): Promise<boolean> {
  const data = await loadStore();
  const draft = data.drafts.find((d) => d.id === id);
  if (!draft) return false;
  data.drafts = data.drafts.filter((d) => d.id !== id);
  if (draft.published_story_id) {
    data.stories = data.stories.filter((s) => s.id !== draft.published_story_id);
  }
  await saveStore(data);
  return true;
}

export async function publishDraft(id: string): Promise<OriginalDraft> {
  const data = await loadStore();
  const idx = data.drafts.findIndex((d) => d.id === id);
  if (idx < 0) throw new Error("Draft not found");
  const draft = data.drafts[idx];
  if (!draft.title.trim()) throw new Error("Title is required to publish");
  if (draft.source_urls.length === 0) {
    throw new Error("Add at least one source permalink before publishing");
  }

  const now = new Date().toISOString();
  const slug = uniqueOriginalSlug(
    draft.title,
    data.stories,
    draft.slug,
    draft.published_story_id,
  );
  if (isBannedOriginalSlug(slug)) {
    throw new Error("That slug is reserved / banned");
  }

  const next: OriginalDraft = {
    ...draft,
    status: "published",
    slug,
    byline: draft.byline.trim() || DEFAULT_ORIGINAL_BYLINE,
    published_at: draft.published_at ?? now,
    updated_at: now,
  };
  const story = storyFromPublishedDraft(next, slug, siteOrigin());
  next.published_story_id = story.id;

  data.drafts[idx] = next;
  const sIdx = data.stories.findIndex((s) => s.id === story.id);
  if (sIdx >= 0) data.stories[sIdx] = story;
  else data.stories.push(story);

  await saveStore(data);
  return next;
}

export async function unpublishDraft(id: string): Promise<OriginalDraft> {
  const data = await loadStore();
  const idx = data.drafts.findIndex((d) => d.id === id);
  if (idx < 0) throw new Error("Draft not found");
  const draft = data.drafts[idx];
  if (draft.published_story_id) {
    data.stories = data.stories.filter((s) => s.id !== draft.published_story_id);
  }
  const next: OriginalDraft = {
    ...draft,
    status: "draft",
    published_story_id: null,
    published_at: null,
    updated_at: new Date().toISOString(),
  };
  data.drafts[idx] = next;
  await saveStore(data);
  return next;
}
