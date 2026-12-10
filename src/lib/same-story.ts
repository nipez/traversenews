/**
 * Same-story / follow-up detection beyond title rewrite Jaccard.
 *
 * Exact URL/title reuse and fuzzy title rewrites live in email-editions.ts
 * (permanent archive + SAME_STORY_LOOKBACK_DAYS). This module catches
 * follow-ups whose earlier headline omitted the project name, using title +
 * dek entity overlap (named projects, sites, addresses, orgs, dollars).
 *
 * No Workers AI binding in wrangler — keep this deterministic and free per pull.
 */

export const FOLLOWUP_LOOKBACK_DAYS = 120;

export type StoryText = {
  title: string;
  dek?: string | null;
};

export type StoryEntities = {
  /** Multi-word project / site / org phrases (normalized). */
  projects: Set<string>;
  dollars: Set<string>;
  addresses: Set<string>;
  /** Distinctive single tokens drawn from projects + proper nouns. */
  tokens: Set<string>;
  raw: string;
};

const GEO_STOP = new Set([
  "cadillac",
  "traverse",
  "city",
  "county",
  "grand",
  "michigan",
  "township",
  "benzie",
  "leelanau",
  "antrim",
  "kalkaska",
  "manistee",
  "missaukee",
  "petoskey",
  "gaylord",
  "frankfort",
  "kingsley",
  "acme",
  "garfield",
  "east",
  "west",
  "north",
  "south",
  "northern",
  "tc",
  "gt",
  "traverse city",
  "grand traverse",
  "grand traverse county",
  "benzie county",
  "leelanau county",
  "antrim county",
  "kalkaska county",
  "manistee county",
  "cadillac city",
  "city of tc",
  "city of traverse city",
  "gt county",
  "oceana",
  "oceana county",
]);

const GENERIC_STOP = new Set([
  "tax",
  "vote",
  "council",
  "plan",
  "works",
  "build",
  "news",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "public",
  "hearing",
  "local",
  "site",
  "former",
  "old",
  "new",
  "energy",
  "grant",
  "bid",
  "backs",
  "capture",
  "reimbursement",
  "housing",
  "development",
  "homes",
  "industrial",
  "property",
  "farm",
  "solar",
  "may",
  "renovate",
  "rebuild",
  "relocate",
  "need",
  "co",
  "locate",
  "colocate",
  "or",
  "and",
  "the",
  "for",
  "at",
  "of",
  "in",
  "on",
  "to",
  "a",
  "an",
  "is",
  "are",
  "was",
  "were",
  "with",
  "from",
  "about",
  "more",
  "says",
  "said",
  "after",
  "before",
  "over",
  "under",
  "into",
  "than",
  "its",
  "their",
  "this",
  "that",
  "bill",
  "bills",
  "millage",
  "fiber",
  "renewable",
  "renewables",
  "service",
  "customers",
  "power",
  "light",
  "tclp",
  "update",
  "report",
  "study",
  "options",
  "leaders",
  "officials",
  "project",
  "proposed",
  "proposal",
  "single",
  "family",
  "rental",
  "rentals",
  "sale",
  "income",
  "restricted",
  "array",
  "toward",
  "state",
  "million",
  "authority",
  "brownfield",
  "redevelopment",
  "application",
  "apply",
  "up",
  "ramps",
  "expands",
  "sources",
  "high",
  "speed",
  "internet",
  "installation",
  "area",
  "side",
  "joining",
  "through",
  "agency",
  "supply",
  "wrong",
  "owners",
  "sent",
  "roughly",
  "august",
  "ballot",
  "levy",
  "road",
  "advanced",
  "commissioners",
  "voters",
  "asks",
  "ask",
  "would",
  "could",
  "will",
  "do",
  "does",
  "did",
  "how",
  "why",
  "what",
  "when",
  "where",
  "who",
]);

const STREET_ABBR: Record<string, string> = {
  street: "st",
  avenue: "ave",
  road: "rd",
  boulevard: "blvd",
  drive: "dr",
  lane: "ln",
  court: "ct",
};

function normalizeEntityText(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9.$]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isStoppedPhrase(phrase: string): boolean {
  if (!phrase) return true;
  if (GEO_STOP.has(phrase)) return true;
  const parts = phrase.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return true;
  return parts.every(
    (p) => GEO_STOP.has(p) || GENERIC_STOP.has(p) || p.length < 3,
  );
}

function addProject(projects: Set<string>, phrase: string) {
  const n = normalizeEntityText(phrase);
  if (isStoppedPhrase(n)) return;
  projects.add(n);
}

function extractDollars(text: string): Set<string> {
  const out = new Set<string>();
  const re = /\$\s*(\d+(?:\.\d+)?)\s*(million|billion|m|b|k)?/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let n = Number.parseFloat(m[1]);
    if (!Number.isFinite(n)) continue;
    const u = (m[2] || "").toLowerCase();
    if (u === "billion" || u === "b") n *= 1e9;
    else if (u === "million" || u === "m") n *= 1e6;
    else if (u === "k") n *= 1e3;
    out.add(String(Math.round(n)));
  }
  return out;
}

function extractAddresses(text: string): Set<string> {
  const out = new Set<string>();
  const re =
    /\b(\d{1,5})\s+([A-Za-z][A-Za-z0-9.'’-]+(?:\s+[A-Za-z][A-Za-z0-9.'’-]*){0,3})\s+(St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Way|Ct|Court)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const street = normalizeEntityText(`${m[1]} ${m[2]} ${m[3]}`).replace(
      /\b(street|avenue|road|boulevard|drive|lane|court)\b/g,
      (x) => STREET_ABBR[x] ?? x,
    );
    if (street) out.add(street);
  }
  return out;
}

function extractProperPhrases(text: string, projects: Set<string>) {
  const re =
    /\b([A-Z][a-zA-Z0-9'’.-]+(?:\s+[A-Z][a-zA-Z0-9'’.-]+){1,4})\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    addProject(projects, m[1]);
  }

  const siteRe =
    /\b(?:former|old)\s+([A-Za-z][A-Za-z0-9'’.-]+(?:\s+[A-Za-z][A-Za-z0-9'’.-]+){0,3})\s+(?:property|site|plant|facility|mill)\b/gi;
  while ((m = siteRe.exec(text))) {
    addProject(projects, m[1]);
    addProject(projects, `former ${m[1]}`);
  }
}

function tokensFromProjects(projects: Set<string>): Set<string> {
  const tokens = new Set<string>();
  for (const phrase of projects) {
    for (const t of phrase.split(/\s+/)) {
      if (t.length >= 4 && !GEO_STOP.has(t) && !GENERIC_STOP.has(t)) {
        tokens.add(t);
      }
    }
  }
  return tokens;
}

function extractTitleProperTokens(title: string, tokens: Set<string>) {
  const re = /\b([A-Z][a-zA-Z0-9'’-]{2,})\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(title))) {
    const t = normalizeEntityText(m[1]);
    if (t.length >= 4 && !GEO_STOP.has(t) && !GENERIC_STOP.has(t)) {
      tokens.add(t);
    }
  }
}

/** Expand GT/TC shorthand so “GT County” can meet “Grand Traverse County”. */
function expandGovAliases(raw: string): string {
  return raw
    .replace(/\bgt county\b/g, "grand traverse county")
    .replace(/\bcity of tc\b/g, "traverse city")
    .replace(/\bco[- ]?locat(?:e|ion|ing)?\b/g, "colocate");
}

export function extractStoryEntities(item: StoryText): StoryEntities {
  const title = item.title || "";
  const dek = item.dek || "";
  const combined = `${title}\n${dek}`;
  const projects = new Set<string>();
  extractProperPhrases(combined, projects);
  const dollars = extractDollars(combined);
  const addresses = extractAddresses(combined);
  const tokens = tokensFromProjects(projects);
  extractTitleProperTokens(title, tokens);
  return {
    projects,
    dollars,
    addresses,
    tokens,
    raw: expandGovAliases(normalizeEntityText(combined)),
  };
}

function facilityCues(raw: string): { coloc: boolean; renovate: boolean } {
  return {
    coloc:
      /\bcolocate\b|governmental center|government center|plante moran|facility study/.test(
        raw,
      ),
    renovate: /\brenovat|\brebuild|\brelocat|\bcolocate\b/.test(raw),
  };
}

function sharesGovActor(a: string, b: string): boolean {
  const gov =
    /grand traverse county|governmental center|government center|traverse city/;
  return gov.test(a) && gov.test(b);
}

function sharedCount(a: Set<string>, b: Set<string>): string[] {
  const out: string[] = [];
  for (const x of a) if (b.has(x)) out.push(x);
  return out;
}

/**
 * True when title+dek entity overlap says B is likely a follow-up / same
 * continuing story as A (or vice versa). Does not replace title Jaccard
 * rewrite matching — call that separately for second-outlet rewrites.
 */
export function textsLikelyFollowUp(a: StoryText, b: StoryText): boolean {
  if (!a.title?.trim() || !b.title?.trim()) return false;
  const A = extractStoryEntities(a);
  const B = extractStoryEntities(b);

  const sharedProjects = sharedCount(A.projects, B.projects);
  if (sharedProjects.length > 0) return true;

  const sharedAddr = sharedCount(A.addresses, B.addresses);
  if (sharedAddr.length > 0) return true;

  const sharedDollars = sharedCount(A.dollars, B.dollars);
  const sharedTokens = sharedCount(A.tokens, B.tokens);
  if (sharedDollars.length > 0 && sharedTokens.length > 0) return true;
  if (sharedTokens.length >= 2) return true;

  const fa = facilityCues(A.raw);
  const fb = facilityCues(B.raw);
  if (
    (fa.coloc || fa.renovate) &&
    (fb.coloc || fb.renovate) &&
    (fa.coloc || fb.coloc) &&
    (fa.renovate || fb.renovate) &&
    sharesGovActor(A.raw, B.raw)
  ) {
    return true;
  }

  return false;
}
