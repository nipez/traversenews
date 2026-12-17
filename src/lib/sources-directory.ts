/**
 * Public /sources directory — Traverse City news outlet profiles + compact
 * grouped link lists derived from the Traverse seed catalog.
 *
 * Editorial: no ratings, no logos, no invented outlets. Disabled Desk sources
 * (e.g. Traverse City Business News) and competing aggregators (dailywise)
 * are never listed. Cadillac News is omitted — it is not in the live seed.
 */
import { createTraverseSeedData } from "@/lib/data/seed";
import type { Source } from "@/lib/types";

export type OutletType = "Print" | "TV" | "Radio" | "Digital";

export type PaywallKind =
  | "free"
  | "metered"
  | "subscription";

export type NewsOutletProfile = {
  /** Seed source id when the outlet is in the Desk catalog; null for curated statewide. */
  sourceId: string | null;
  name: string;
  homepage: string;
  type: OutletType;
  coverage: string;
  primaryBeat: string;
  frequency: string;
  paywall: PaywallKind;
  /** Short display label for the paywall field. */
  paywallLabel: string;
  howWeUse: string;
  section: "local" | "statewide";
};

/** Visible on every profile — keep in sync when re-checking walls. */
export const PAYWALL_LAST_CHECKED = "Dec 2026";

/**
 * Primary news outlets profiled on /sources.
 * Homepages must match seed (or the curated statewide URL) exactly.
 */
export const NEWS_OUTLET_PROFILES: NewsOutletProfile[] = [
  {
    sourceId: "src_ticker",
    name: "The Ticker",
    homepage: "https://www.traverseticker.com",
    type: "Digital",
    coverage: "Traverse City and Grand Traverse County",
    primaryBeat: "Local news and civic",
    frequency: "Daily (web)",
    paywall: "free",
    paywallLabel: "Free",
    howWeUse:
      "Primary local wire for daily headlines in the morning letter and homepage bay.",
    section: "local",
  },
  {
    sourceId: "src_re",
    name: "Traverse City Record-Eagle",
    homepage: "https://www.record-eagle.com",
    type: "Print",
    coverage: "Traverse City and northwest Michigan",
    primaryBeat: "Local and regional news",
    frequency: "Daily (print + web)",
    paywall: "metered",
    paywallLabel: "Metered paywall",
    howWeUse:
      "Headlines and short dek only for the morning letter and bay — never the paywalled body.",
    section: "local",
  },
  {
    sourceId: "src_ipr",
    name: "IPR News (Interlochen Public Radio)",
    homepage: "https://www.interlochenpublicradio.org",
    type: "Radio",
    coverage: "Northwest Michigan",
    primaryBeat: "Regional news and public radio",
    frequency: "Daily (broadcast + web)",
    paywall: "free",
    paywallLabel: "Free",
    howWeUse:
      "Regional and statewide stories that round out the morning letter and homepage bay.",
    section: "local",
  },
  {
    sourceId: "src_910",
    name: "9&10 News",
    homepage: "https://www.9and10news.com",
    type: "TV",
    coverage: "Northern lower Michigan (Cadillac / Traverse City DMA)",
    primaryBeat: "Breaking and regional TV news",
    frequency: "Daily (broadcast + web)",
    paywall: "free",
    paywallLabel: "Free",
    howWeUse:
      "Breaking and regional headlines for the morning letter and homepage bay.",
    section: "local",
  },
  {
    sourceId: "src_upnorth",
    name: "UpNorthLive (WPBN/WGTU)",
    homepage: "https://upnorthlive.com/",
    type: "TV",
    coverage: "Traverse City television market (7&4)",
    primaryBeat: "Local TV news",
    frequency: "Daily (broadcast + web)",
    paywall: "free",
    paywallLabel: "Free",
    howWeUse:
      "Local TV headlines capped on Around the bay so one wire does not dominate the mix.",
    section: "local",
  },
  {
    sourceId: "src_leelanau_ent",
    name: "Leelanau Enterprise",
    homepage: "https://leelanaunews.com/",
    type: "Print",
    coverage: "Leelanau County",
    primaryBeat: "County news and civic",
    frequency: "Weekly (print + web)",
    paywall: "subscription",
    paywallLabel: "Subscription paywall",
    howWeUse:
      "County headlines for the morning letter and bay; link out for the full story.",
    section: "local",
  },
  {
    sourceId: "src_omp_gazette",
    name: "Old Mission Gazette",
    homepage: "https://www.oldmission.net/",
    type: "Digital",
    coverage: "Old Mission Peninsula",
    primaryBeat: "Peninsula community news",
    frequency: "Regular (web)",
    paywall: "free",
    paywallLabel: "Free",
    howWeUse:
      "Peninsula coverage that fills in the morning letter and homepage bay.",
    section: "local",
  },
  {
    sourceId: "src_glenarbor_sun",
    name: "Glen Arbor Sun",
    homepage: "https://glenarborsun.com/",
    type: "Digital",
    coverage: "Glen Arbor and western Leelanau",
    primaryBeat: "Community news",
    frequency: "Regular (web)",
    paywall: "free",
    paywallLabel: "Free",
    howWeUse:
      "Western Leelanau headlines for the morning letter and homepage bay.",
    section: "local",
  },
  {
    sourceId: "src_elk_news",
    name: "Elk Rapids News",
    homepage: "https://www.elkrapidsnews.com/",
    type: "Print",
    coverage: "Elk Rapids and Antrim County shoreline",
    primaryBeat: "Community news",
    frequency: "Weekly (print / PDF)",
    paywall: "free",
    paywallLabel: "Free (print / PDF editions)",
    howWeUse:
      "Weekly community headlines pulled as headline and link for the letter and bay.",
    section: "local",
  },
  {
    sourceId: "src_benzie_rp",
    name: "Benzie Record Patriot",
    homepage: "https://www.recordpatriot.com/",
    type: "Print",
    coverage: "Benzie County",
    primaryBeat: "County news",
    frequency: "Regular (print + web)",
    paywall: "subscription",
    paywallLabel: "Subscription paywall",
    howWeUse:
      "Benzie headlines for regional coverage in the morning letter and bay.",
    section: "local",
  },
  {
    sourceId: "src_betsie",
    name: "The Betsie Current",
    homepage: "https://betsiecurrent.com/",
    type: "Print",
    coverage: "Frankfort, Beulah, and western Benzie",
    primaryBeat: "Independent community news",
    frequency: "Regular (print + web)",
    paywall: "free",
    paywallLabel: "Free",
    howWeUse:
      "Independent Benzie coverage that supplements the morning letter and bay.",
    section: "local",
  },
  {
    sourceId: "src_antrim_review",
    name: "Antrim Review",
    homepage: "https://www.antrimreview.net/",
    type: "Print",
    coverage: "Antrim County (Kalkaska Review is the same shop)",
    primaryBeat: "County news",
    frequency: "Weekly (print + web)",
    paywall: "free",
    paywallLabel: "Free",
    howWeUse:
      "Antrim County headlines for the morning letter and homepage bay.",
    section: "local",
  },
  {
    sourceId: "src_northern",
    name: "Northern Express",
    homepage: "https://www.northernexpress.com",
    type: "Print",
    coverage: "Traverse City and northern Michigan",
    primaryBeat: "Arts, culture, and weekly features",
    frequency: "Weekly",
    paywall: "free",
    paywallLabel: "Free",
    howWeUse:
      "Arts and weekly features that feed the letter and events-adjacent coverage.",
    section: "local",
  },
  {
    sourceId: null,
    name: "Michigan Advance",
    homepage: "https://michiganadvance.com/",
    type: "Digital",
    coverage: "Statewide Michigan",
    primaryBeat: "State politics and policy",
    frequency: "Daily (web)",
    paywall: "free",
    paywallLabel: "Free",
    howWeUse:
      "Statewide context when a Michigan story matters for readers up north.",
    section: "statewide",
  },
];

/** Source ids that must never appear on the public directory. */
export const SOURCES_DIRECTORY_BLOCKLIST = new Set([
  "src_tcbn", // Traverse City Business News — Desk Off (paywall)
]);

/** Competing aggregators never listed (not in seed; guard for future adds). */
export const SOURCES_DIRECTORY_BLOCKED_HOSTS = [
  "dailywise.com",
  "www.dailywise.com",
];

export type SourcesLinkGroup = {
  id: string;
  title: string;
  links: Array<{ name: string; href: string }>;
};

const GROUP_BEAT_IDS: Record<string, string[]> = {
  civic: ["beat_government"],
  safety: ["beat_public_safety"],
  schools: ["beat_schools"],
  events: ["beat_events", "beat_arts", "beat_shows"],
};

const GROUP_TITLES: Record<string, string> = {
  civic: "Civic & Government",
  safety: "Public Safety & Alerts",
  schools: "Schools",
  events: "Events, Arts & Shows",
};

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function isBlockedHost(homepage: string): boolean {
  const host = hostnameOf(homepage);
  return SOURCES_DIRECTORY_BLOCKED_HOSTS.some(
    (blocked) => host === blocked || host.endsWith(`.${blocked}`),
  );
}

function isDirectoryEligible(source: Source): boolean {
  if (!source.enabled) return false;
  if (SOURCES_DIRECTORY_BLOCKLIST.has(source.id)) return false;
  if (isBlockedHost(source.homepage)) return false;
  // Skip our own desk original and Facebook tip-wire duplicates in groups
  // when they would crowd civic/safety lists — public safety FB alerts stay.
  if (source.id === "src_tn") return false;
  if (source.id === "src_reader_events") return false;
  return true;
}

function dedupeGroupLinks(
  links: Array<{ name: string; href: string }>,
): Array<{ name: string; href: string }> {
  const byName = new Map<string, { name: string; href: string }>();
  for (const link of links) {
    const nameKey = link.name.trim().toLowerCase();
    const prev = byName.get(nameKey);
    // Same shop can appear twice in seed (e.g. City Opera House arts + shows).
    // Prefer the shorter homepage URL when names collide.
    if (!prev || link.href.length < prev.href.length) {
      byName.set(nameKey, link);
    }
  }
  const seenHref = new Set<string>();
  const out: Array<{ name: string; href: string }> = [];
  for (const link of byName.values()) {
    const hrefKey = link.href.replace(/\/$/, "").toLowerCase();
    if (seenHref.has(hrefKey)) continue;
    seenHref.add(hrefKey);
    out.push(link);
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Seed-backed compact groups for the secondary lists on /sources. */
export function getSourcesLinkGroups(
  sources: Source[] = createTraverseSeedData().sources,
): SourcesLinkGroup[] {
  const groups: SourcesLinkGroup[] = [];
  for (const [id, beatIds] of Object.entries(GROUP_BEAT_IDS)) {
    const beatSet = new Set(beatIds);
    const links = dedupeGroupLinks(
      sources
        .filter((s) => beatSet.has(s.beat_id) && isDirectoryEligible(s))
        // Northern Express is profiled above — keep it out of the compact arts list.
        .filter((s) => s.id !== "src_northern")
        .map((s) => ({ name: s.name, href: s.homepage }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    );
    if (links.length === 0) continue;
    groups.push({ id, title: GROUP_TITLES[id] ?? id, links });
  }
  return groups;
}

/** Profiles that still match an enabled seed row (or curated statewide). */
export function getActiveNewsOutletProfiles(
  sources: Source[] = createTraverseSeedData().sources,
): NewsOutletProfile[] {
  const byId = new Map(sources.map((s) => [s.id, s]));
  return NEWS_OUTLET_PROFILES.filter((profile) => {
    if (isBlockedHost(profile.homepage)) return false;
    if (!profile.sourceId) return true; // curated statewide
    if (SOURCES_DIRECTORY_BLOCKLIST.has(profile.sourceId)) return false;
    const seed = byId.get(profile.sourceId);
    if (!seed) return false;
    return seed.enabled;
  });
}

export function localNewsProfiles(
  profiles: NewsOutletProfile[] = getActiveNewsOutletProfiles(),
): NewsOutletProfile[] {
  return profiles.filter((p) => p.section === "local");
}

export function statewideNewsProfiles(
  profiles: NewsOutletProfile[] = getActiveNewsOutletProfiles(),
): NewsOutletProfile[] {
  return profiles.filter((p) => p.section === "statewide");
}

/** Assert helpers for tests — disabled / blocked outlets must stay out. */
export function directoryExcludesDisabledAndAggregators(
  sources: Source[] = createTraverseSeedData().sources,
): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const profiles = getActiveNewsOutletProfiles(sources);
  const groups = getSourcesLinkGroups(sources);
  const allNames = [
    ...profiles.map((p) => p.name),
    ...groups.flatMap((g) => g.links.map((l) => l.name)),
  ];
  const allHrefs = [
    ...profiles.map((p) => p.homepage),
    ...groups.flatMap((g) => g.links.map((l) => l.href)),
  ];

  if (allNames.some((n) => /business news/i.test(n))) {
    reasons.push("Traverse City Business News must not appear");
  }
  if (allHrefs.some((h) => /dailywise\.com/i.test(h))) {
    reasons.push("dailywise.com must not appear");
  }
  if (profiles.some((p) => /cadillac news/i.test(p.name))) {
    reasons.push("Cadillac News is not in live seed — omit from profiles");
  }
  for (const p of profiles) {
    if (!p.sourceId) continue;
    const seed = sources.find((s) => s.id === p.sourceId);
    if (seed && !seed.enabled) {
      reasons.push(`Profile ${p.sourceId} is disabled in seed`);
    }
  }
  return { ok: reasons.length === 0, reasons };
}
