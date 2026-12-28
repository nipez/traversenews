import { getPublicOriginalByline } from "@/lib/originals";
import type { PublicOriginalCard } from "@/lib/public-snapshots";
import { getSite, siteOrigin, siteWordmark } from "@/lib/sites";

/**
 * Absolute square brand mark — Google Organization logo (SERP).
 * Prefer the 192×192 PNG over favicon.ico (ICO is not ideal for ImageObject).
 */
export function siteLogoUrl(): string {
  return `${siteOrigin()}/favicon-192x192.png`;
}

/** ImageObject for Organization / publisher logo (112px+ square required). */
export function siteLogoImageObject() {
  return {
    "@type": "ImageObject" as const,
    url: siteLogoUrl(),
    width: 192,
    height: 192,
  };
}

/**
 * Default share / NewsArticle image when a story has no photo.
 * Prefers the site hero art; falls back to the favicon.
 */
export function siteDefaultImageUrl(): string {
  const hero = getSite().hero.src?.trim();
  if (hero) {
    if (hero.startsWith("http://") || hero.startsWith("https://")) return hero;
    const path = hero.startsWith("/") ? hero : `/${hero}`;
    return `${siteOrigin()}${path}`;
  }
  return siteLogoUrl();
}

export function organizationJsonLd() {
  const site = getSite();
  const origin = siteOrigin();
  return {
    "@type": "Organization",
    "@id": `${origin}/#organization`,
    name: site.name,
    url: origin,
    logo: siteLogoImageObject(),
  };
}

export function websiteJsonLd() {
  const site = getSite();
  const origin = siteOrigin();
  const mark = siteWordmark();
  return {
    "@type": "WebSite",
    "@id": `${origin}/#website`,
    name: mark,
    url: origin,
    description: site.description,
    publisher: { "@id": `${origin}/#organization` },
    inLanguage: "en-US",
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${origin}/search?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

/**
 * Site-wide graph for the root layout: Organization + WebSite.
 * Place / brand come from getSite() — never hardcode Traverse City.
 */
export function siteGraphJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [organizationJsonLd(), websiteJsonLd()],
  };
}

function absoluteUrl(maybe: string | null | undefined, fallbackPath: string): string {
  const origin = siteOrigin();
  const raw = (maybe ?? "").trim();
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  if (raw.startsWith("/")) return `${origin}${raw}`;
  return `${origin}${fallbackPath}`;
}

/**
 * NewsArticle for a published original. Author is the desk Organization
 * (wordmark), never a staff name.
 */
export function newsArticleJsonLd(story: PublicOriginalCard) {
  const origin = siteOrigin();
  const url = absoluteUrl(story.url, `/story/${story.slug}`);
  const desk = getPublicOriginalByline();
  const image = story.image_url?.trim() || siteDefaultImageUrl();

  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: story.title,
    description: story.dek || undefined,
    datePublished: story.published_at,
    // Public cards do not carry a separate updated_at; publish time is authoritative.
    dateModified: story.published_at,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    url,
    image: [image],
    author: {
      "@type": "Organization",
      name: desk,
      url: origin,
    },
    publisher: {
      "@type": "Organization",
      name: getSite().name,
      url: origin,
      logo: siteLogoImageObject(),
    },
  };
}

/**
 * BreadcrumbList for a public page. `crumbs` are ordered root → leaf.
 * Each crumb needs a name; `item` (absolute or path) is optional on the leaf.
 */
export function breadcrumbListJsonLd(
  crumbs: Array<{ name: string; path?: string }>,
) {
  const origin = siteOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, i) => {
      const entry: Record<string, unknown> = {
        "@type": "ListItem",
        position: i + 1,
        name: crumb.name,
      };
      if (crumb.path) {
        entry.item =
          crumb.path.startsWith("http://") || crumb.path.startsWith("https://")
            ? crumb.path
            : `${origin}${crumb.path.startsWith("/") ? crumb.path : `/${crumb.path}`}`;
      }
      return entry;
    }),
  };
}

/**
 * FAQPage for SEO answer boxes. Answers must be editorial copy already on
 * the page — never invent facts (closings, break dates) here.
 */
export function faqPageJsonLd(
  faqs: Array<{ question: string; answer: string }>,
) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

/**
 * CollectionPage hub for /schools — closings, calendars, and district dates.
 * Name/description must match on-page copy; never invent closings here.
 */
export function schoolsHubJsonLd(opts: {
  name: string;
  description: string;
  path?: string;
}) {
  const origin = siteOrigin();
  const path = opts.path ?? "/schools";
  const url = `${origin}${path.startsWith("/") ? path : `/${path}`}`;
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${url}#webpage`,
    name: opts.name,
    description: opts.description,
    url,
    isPartOf: { "@id": `${origin}/#website` },
    about: {
      "@type": "Thing",
      name: `${getSite().place} area schools`,
    },
  };
}

export type NewsMediaOrgInput = {
  name: string;
  url: string;
};

/**
 * NewsMediaOrganization nodes for profiled outlets on /sources.
 * Text-only directory — no logos (we do not have third-party logo rights).
 */
export function newsMediaOrganizationJsonLd(outlets: NewsMediaOrgInput[]) {
  return outlets.map((outlet) => ({
    "@type": "NewsMediaOrganization",
    name: outlet.name,
    url: outlet.url,
  }));
}

/**
 * ItemList of profiled news outlets for /sources (local + statewide).
 * `item` points at the outlet homepage, not a traverse.news subpage.
 */
export function sourcesItemListJsonLd(
  outlets: NewsMediaOrgInput[],
  opts: { name?: string; path?: string } = {},
) {
  const origin = siteOrigin();
  const path = opts.path ?? "/sources";
  const pageUrl = `${origin}${path.startsWith("/") ? path : `/${path}`}`;
  return {
    "@type": "ItemList",
    "@id": `${pageUrl}#outlet-list`,
    name: opts.name ?? "Traverse City news sources",
    url: pageUrl,
    numberOfItems: outlets.length,
    itemListElement: outlets.map((outlet, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: outlet.name,
      item: {
        "@type": "NewsMediaOrganization",
        name: outlet.name,
        url: outlet.url,
      },
    })),
  };
}

/**
 * Combined /sources schema: ItemList + top-level NewsMediaOrganization
 * nodes for each profiled outlet (no third-party logos).
 */
export function sourcesDirectoryJsonLd(
  outlets: NewsMediaOrgInput[],
  opts: { name?: string; path?: string } = {},
) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      sourcesItemListJsonLd(outlets, opts),
      ...newsMediaOrganizationJsonLd(outlets),
    ],
  };
}
