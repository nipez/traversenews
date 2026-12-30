/**
 * Public /sources directory — Traverse City news outlet profiles + compact
 * grouped link lists derived from the Traverse seed catalog.
 *
 * Editorial: no ratings, no logos, no invented outlets. Competing aggregators
 * (dailywise) are never listed. Curated regional desks (Cadillac News,
 * Manistee News Advocate) and directory-only profiles (TC Business News —
 * Desk Off for pulls) may appear even when not in the live enabled seed.
 */
import { createTraverseSeedData } from "@/lib/data/seed";
import type { Source } from "@/lib/types";

export type OutletType = "Print" | "TV" | "Radio" | "Digital";

export type PaywallKind =
  | "free"
  | "metered"
  | "subscription";

export type NewsOutletProfile = {
  /**
   * Seed source id when the outlet is in the Desk catalog; null for curated
   * statewide or regional desks not in the live seed.
   */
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
  /** One reader-facing sentence for the public directory card. */
  howWeUse: string;
  section: "local" | "statewide";
  /**
   * Keep on the public directory even when the matching seed row is Off
   * (e.g. hard-paywall eyes-only desks we still profile).
   */
  includeWhenDisabled?: boolean;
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
      "Daily local news and civic coverage for Traverse City and Grand Traverse County.",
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
      "The daily newspaper for Traverse City and northwest Michigan; some stories ask for a subscription.",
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
      "Public radio news for northwest Michigan, on the air and online.",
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
      "Regional TV news for northern lower Michigan, including Traverse City.",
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
      "Local television news for the Traverse City viewing area.",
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
      "Weekly county news and civic coverage for Leelanau County.",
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
      "Community news for the Old Mission Peninsula.",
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
      "Community news for Glen Arbor and western Leelanau County.",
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
      "Weekly community news for Elk Rapids and the Antrim County shoreline.",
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
      "County news for Benzie County.",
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
      "Independent community news for Frankfort, Beulah, and western Benzie.",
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
      "Weekly county news for Antrim County.",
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
      "Weekly arts, culture, and feature reporting for Traverse City and northern Michigan.",
    section: "local",
  },
  {
    sourceId: "src_tcbn",
    name: "Traverse City Business News",
    homepage: "https://www.tcbusinessnews.com/",
    type: "Print",
    coverage: "Traverse City business and nonprofits",
    primaryBeat: "Local business",
    frequency: "Monthly (print + web)",
    paywall: "subscription",
    paywallLabel: "Subscription paywall",
    howWeUse:
      "Monthly business and nonprofit coverage for Traverse City; most stories require a subscription.",
    section: "local",
    includeWhenDisabled: true,
  },
  {
    sourceId: null,
    name: "Cadillac News",
    homepage: "https://www.cadillacnews.com",
    type: "Print",
    coverage: "Cadillac and Wexford / Osceola / Missaukee counties",
    primaryBeat: "Regional news",
    frequency: "Daily (print + web)",
    paywall: "metered",
    paywallLabel: "Metered paywall",
    howWeUse:
      "Daily news for Cadillac and Wexford, Osceola, and Missaukee counties.",
    section: "local",
  },
  {
    sourceId: null,
    name: "Manistee News Advocate",
    homepage: "https://www.manisteenews.com/",
    type: "Print",
    coverage: "Manistee County and Lake Michigan shoreline",
    primaryBeat: "County news",
    frequency: "Daily (print + web)",
    paywall: "metered",
    paywallLabel: "Metered paywall",
    howWeUse:
      "Daily news for Manistee County and the Lake Michigan shoreline.",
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
      "Statewide Michigan politics and policy, useful when a Lansing story matters up north.",
    section: "statewide",
  },
];

/**
 * Source ids that must never appear on the public directory (compact groups
 * or profiles). Empty for now — TCBN is profiled with includeWhenDisabled.
 */
export const SOURCES_DIRECTORY_BLOCKLIST = new Set<string>([]);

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

/**
 * Profiles that still match an enabled seed row, a directory-only (disabled)
 * seed row marked includeWhenDisabled, or a curated outlet (null sourceId).
 */
export function getActiveNewsOutletProfiles(
  sources: Source[] = createTraverseSeedData().sources,
): NewsOutletProfile[] {
  const byId = new Map(sources.map((s) => [s.id, s]));
  return NEWS_OUTLET_PROFILES.filter((profile) => {
    if (isBlockedHost(profile.homepage)) return false;
    if (!profile.sourceId) return true; // curated statewide / regional
    if (SOURCES_DIRECTORY_BLOCKLIST.has(profile.sourceId)) return false;
    const seed = byId.get(profile.sourceId);
    if (!seed) return false;
    if (seed.enabled) return true;
    return Boolean(profile.includeWhenDisabled);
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

/** Public pill: Free, or Paywalled for metered and subscription walls. */
export function outletPaywallBadge(paywall: PaywallKind): "Free" | "Paywalled" {
  return paywall === "free" ? "Free" : "Paywalled";
}

/** Public pill: Daily / Weekly / Monthly, else the first frequency word. */
export function outletFrequencyBadge(frequency: string): string {
  const head = frequency.trim().split(/[\s(/]/)[0] ?? "";
  if (/^daily$/i.test(head)) return "Daily";
  if (/^weekly$/i.test(head)) return "Weekly";
  if (/^monthly$/i.test(head)) return "Monthly";
  if (/^regular$/i.test(head)) return "Regular";
  return head || frequency;
}

/** Strings that must never appear in public /sources copy. */
export const SOURCES_PUBLIC_JARGON = [
  "Active desks from our catalog",
  "left Off in Desk pulls",
  "profiled here so readers know the shop",
  "never the paywalled body",
  "Desk pulls",
  "homepage bay",
  "Eyes Only",
] as const;

/**
 * Assert helpers for tests — aggregators stay out; disabled seed profiles
 * appear only when marked includeWhenDisabled; compact groups never list
 * disabled desks.
 */
export function directoryExcludesDisabledAndAggregators(
  sources: Source[] = createTraverseSeedData().sources,
): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const profiles = getActiveNewsOutletProfiles(sources);
  const groups = getSourcesLinkGroups(sources);
  const allHrefs = [
    ...profiles.map((p) => p.homepage),
    ...groups.flatMap((g) => g.links.map((l) => l.href)),
  ];

  if (allHrefs.some((h) => /dailywise\.com/i.test(h))) {
    reasons.push("dailywise.com must not appear");
  }
  for (const g of groups) {
    if (g.links.some((l) => /business news/i.test(l.name))) {
      reasons.push("TCBN must not appear in compact groups");
    }
  }
  for (const p of profiles) {
    if (!p.sourceId) continue;
    const seed = sources.find((s) => s.id === p.sourceId);
    if (seed && !seed.enabled && !p.includeWhenDisabled) {
      reasons.push(`Profile ${p.sourceId} is disabled in seed`);
    }
  }
  return { ok: reasons.length === 0, reasons };
}
