import Link from "next/link";
import { notFound } from "next/navigation";
import { PublicShell } from "@/components/PublicShell";
import { CivicList } from "@/components/CivicList";
import { JsonLd } from "@/components/JsonLd";
import { MorningScanSignup } from "@/components/MorningScanSignup";
import { TonightBlock } from "@/components/TonightBlock";
import { formatStoryDateline } from "@/lib/dates";
import {
  eventResultKey,
  eventResultNameForStory,
} from "@/lib/event-results";
import {
  breadcrumbListJsonLd,
  newsArticleJsonLd,
  siteDefaultImageUrl,
} from "@/lib/json-ld";
import {
  getHomeSnapshot,
  getOriginalsSnapshot,
  homeRailFromSnapshot,
  type PublicOriginalCard,
} from "@/lib/public-snapshots";
import { sourceLinksFromUrls } from "@/lib/source-links";
import {
  formatPublicOriginalByline,
  getPublicOriginalByline,
} from "@/lib/originals";
import { publicPageMeta, storyDocumentTitle } from "@/lib/page-meta";
import {
  isQuotedParagraph,
  readTimeMinutes,
  stripOuterQuotes,
} from "@/lib/story-display";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

async function loadOriginal(slug: string): Promise<PublicOriginalCard | null> {
  const snap = await getOriginalsSnapshot();
  return snap.bySlug[slug] ?? null;
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const story = await loadOriginal(slug);
  if (!story) return publicPageMeta("Story");
  const path = `/story/${slug}`;
  const image = story.image_url?.trim() || siteDefaultImageUrl();
  return publicPageMeta(storyDocumentTitle(story.title), {
    absoluteTitle: true,
    description: story.dek,
    authors: [{ name: getPublicOriginalByline() }],
    canonicalPath: path,
    openGraph: {
      type: "article",
      publishedTime: story.published_at,
      modifiedTime: story.published_at,
      images: [{ url: image }],
    },
  });
}

export default async function StoryPage({ params }: Props) {
  const { slug } = await params;
  const story = await loadOriginal(slug);
  if (!story) notFound();

  // Rail + also-covered from home snapshot (second thin get — no full store).
  const home = await getHomeSnapshot();
  const { civic, tonight, also } = homeRailFromSnapshot(home);

  const paragraphs = (story.body ?? "").split(/\n\n+/).filter(Boolean);
  const section = story.section;
  const readMins = readTimeMinutes(story.body);
  const dateline = formatStoryDateline(story.published_at);
  const sourceLinks = sourceLinksFromUrls(story.source_urls);
  const eventName = eventResultNameForStory({
    event_result: story.event_result,
    event_name: story.event_name,
    title: story.title,
  });
  const eventKey = eventName ? eventResultKey(eventName) : null;

  const captionParts = [story.image_caption, story.image_credit]
    .map((p) => p?.trim())
    .filter(Boolean);
  const captionLine = captionParts.join(" · ");

  return (
    <PublicShell active="/story" header="compact">
      <JsonLd data={newsArticleJsonLd(story)} />
      <JsonLd
        data={breadcrumbListJsonLd([
          { name: "Today", path: "/" },
          { name: story.title, path: `/story/${story.slug}` },
        ])}
      />
      <div className="story-page">
        <header className="story-hero">
          {section ? (
            <div className="lead-kicker-row">
              <span className="lead-sq" aria-hidden />
              <p className="lead-kicker">
                {/^schools?$/i.test(section) ? (
                  <Link href="/schools" className="lead-kicker-link">
                    {section}
                  </Link>
                ) : (
                  section
                )}
              </p>
            </div>
          ) : null}
          <h1 className="story-hed">{story.title}</h1>
          {story.dek ? <p className="story-dek">{story.dek}</p> : null}
          <p className="lead-byline story-byline">
            {formatPublicOriginalByline(story.byline)}
            {dateline ? ` · ${dateline}` : null}
            {readMins ? ` · ${readMins} min read` : null}
          </p>
          {/^schools?$/i.test(section ?? "") ? (
            <p className="story-results-link">
              Schools ·{" "}
              <Link href="/schools">Closings &amp; calendars</Link>
            </p>
          ) : null}
          {eventName && eventKey ? (
            <p className="story-results-link">
              Results ·{" "}
              <Link href={`/results#${eventKey}`}>{eventName}</Link>
            </p>
          ) : null}
        </header>

        <div className="story-layout">
          <article className="story-main">
            {story.image_url ? (
              <figure className="story-figure">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={story.image_url}
                  alt=""
                  className="story-figure-img"
                />
                {captionLine ? (
                  <figcaption className="story-figure-cap">
                    {captionLine}
                  </figcaption>
                ) : null}
              </figure>
            ) : null}

            <div className="prose-article story-prose">
              {paragraphs.map((p) =>
                isQuotedParagraph(p) ? (
                  <blockquote key={p.slice(0, 40)} className="pull-quote">
                    {stripOuterQuotes(p)}
                  </blockquote>
                ) : (
                  <p key={p.slice(0, 40)}>{p}</p>
                ),
              )}
            </div>

            {sourceLinks.length > 0 ? (
              <section className="story-record">
                <h2 className="story-record-hed">From the local record</h2>
                <ul className="story-record-list">
                  {sourceLinks.map((link) => (
                    <li key={link.url}>
                      <span className="story-record-name">{link.name}</span>
                      {" · "}
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="story-record-url"
                      >
                        {link.url
                          .replace(/^https?:\/\//, "")
                          .replace(/\/$/, "")}
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <div className="story-signup">
              <MorningScanSignup variant="banner" pitch="story" />
            </div>

            <div className="story-tips">
              <p className="story-tips-kicker">Tips</p>
              <p className="story-tips-copy">
                Corrections or something we missed?{" "}
                <Link href="/tips">Send a tip</Link>.
              </p>
            </div>
          </article>

          <aside className="story-rail" aria-label="Alongside this story">
            <CivicList
              events={civic}
              showStamp
              linkLabel="Calendar"
              limit={4}
            />
            <TonightBlock events={tonight} limit={4} showStamp />
          </aside>
        </div>

        <section className="story-also">
          <h2 className="bay-hed">Also being covered</h2>
          <ul className="story-also-list">
            {also.map((item) => (
              <li key={item.id} className="story-also-item">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="story-also-link"
                >
                  {item.title}{" "}
                  <span className="text-muted" aria-hidden>
                    ↗
                  </span>
                </a>
                <div className="story-also-sources">
                  {item.sources.map((s) => (
                    <span key={s.id} className="source-box">
                      {s.name}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </PublicShell>
  );
}
