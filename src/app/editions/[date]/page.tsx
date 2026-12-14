import Link from "next/link";
import { notFound } from "next/navigation";
import { AroundTheBay } from "@/components/AroundTheBay";
import { CivicList } from "@/components/CivicList";
import { LeadStory } from "@/components/LeadStory";
import { PublicShell } from "@/components/PublicShell";
import { TonightBlock } from "@/components/TonightBlock";
import {
  formatEditionLabel,
  isValidEditionDate,
} from "@/lib/editions";
import { isLinkableOriginalSlug } from "@/lib/data/scrub";
import { publicPageMeta } from "@/lib/page-meta";
import {
  getEditionsSnapshot,
  getOriginalsSnapshot,
} from "@/lib/public-snapshots";
import type { ClusteredStory, EventItem } from "@/lib/types";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ date: string }> };

export async function generateMetadata({ params }: Props) {
  const { date } = await params;
  if (!isValidEditionDate(date)) return publicPageMeta("Edition");
  return publicPageMeta(`${formatEditionLabel(date)} edition`, {
    canonicalPath: `/editions/${date}`,
  });
}

export default async function EditionPage({ params }: Props) {
  const { date } = await params;
  if (!isValidEditionDate(date)) notFound();
  const [snap, originals] = await Promise.all([
    getEditionsSnapshot(),
    getOriginalsSnapshot(),
  ]);
  const edition = snap.editions.find((e) => e.date === date);
  if (!edition) notFound();

  const lead = edition.lead
    ? ({
        id: `edition-lead-${date}`,
        title: edition.lead.title,
        dek: edition.lead.dek,
        url: edition.lead.url,
        published_at: edition.lead.published_at,
        sources: edition.lead.sources.map((name, i) => ({
          id: `s${i}`,
          name,
        })),
        is_original: edition.lead.is_original,
        byline: edition.lead.byline,
        slug: edition.lead.slug,
        image_url: null,
        body: null,
      } satisfies ClusteredStory)
    : null;

  // Archive leads may still name unpublished / killed originals — plain text.
  const leadLinkable = Boolean(
    lead?.slug && isLinkableOriginalSlug(lead.slug, originals.bySlug),
  );

  const around: ClusteredStory[] = edition.around.map((card, i) => ({
    id: `edition-around-${date}-${i}`,
    title: card.title,
    dek: card.dek,
    url: card.url,
    published_at: card.published_at,
    sources: card.sources.map((name, j) => ({ id: `s${i}-${j}`, name })),
    is_original: false,
    byline: null,
    slug: null,
    image_url: null,
    body: null,
  }));

  const events: EventItem[] = edition.events.map((e, i) => ({
    id: `edition-evt-${date}-${i}`,
    title: e.title,
    starts_at: e.starts_at,
    place: e.place,
    url: e.url,
    source_id: "edition",
  }));

  const civic: EventItem[] = edition.civic.map((e, i) => ({
    id: `edition-civic-${date}-${i}`,
    title: e.title,
    starts_at: e.starts_at,
    place: e.place,
    url: e.url,
    source_id: "edition",
  }));

  const label = formatEditionLabel(date);

  return (
    <PublicShell active="/">
      <div className="mb-8 border-b border-rule pb-6">
        <p className="text-[0.7rem] font-semibold tracking-[0.08em] text-teal uppercase">
          Edition archive
        </p>
        <h1 className="mt-2 font-serif text-3xl text-ink md:text-4xl">
          {label}
        </h1>
        <p className="mt-2 max-w-2xl text-[#444]">
          That day’s homepage.
        </p>
        <p className="mt-2 text-sm text-muted">
          Captured{" "}
          {new Date(edition.captured_at).toLocaleString("en-US", {
            timeZone: "America/Detroit",
            dateStyle: "medium",
            timeStyle: "short",
          })}
          {" · "}
          <Link href="/editions" className="text-teal">
            All editions
          </Link>
        </p>
      </div>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-10">
          {lead ? <LeadStory lead={lead} linkable={leadLinkable} /> : null}
          <hr className="rule" />
          <AroundTheBay items={around} />
        </div>

        <aside className="space-y-8">
          <TonightBlock events={events} />
          <CivicList events={civic} linkLabel="Archive" />
        </aside>
      </div>
    </PublicShell>
  );
}
