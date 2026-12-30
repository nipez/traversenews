import Link from "next/link";
import { formatShortDate } from "@/lib/dates";

/** Fields LeadStory actually renders (full Story / ClusteredStory / public snapshot). */
type Lead = {
  title: string;
  dek: string;
  url: string;
  published_at: string;
  is_original: boolean;
  byline: string | null;
  slug: string | null;
  image_url?: string | null;
  image_credit?: string | null;
  image_caption?: string | null;
};

function leadCaption(lead: Lead): string | null {
  const caption = lead.image_caption?.trim() ?? "";
  const credit = lead.image_credit?.trim() ?? "";
  const line = [caption, credit].filter(Boolean).join(" · ");
  return line || null;
}

/** Homepage original lead — published traverse.news originals only. Skip if none. */
export function LeadStory({
  lead,
  linkable = true,
}: {
  lead: Lead;
  /** When false (unpublished / killed archive lead), render plain text. */
  linkable?: boolean;
}) {
  if (!lead.is_original) return null;

  const href = lead.slug ? `/story/${lead.slug}` : lead.url;
  const caption = leadCaption(lead);
  const hasPhoto = Boolean(lead.image_url?.trim());

  return (
    <article
      className={`lead-original anim-rise${hasPhoto ? " lead-has-photo" : " lead-no-photo"}`}
    >
      <div className="lead-frame">
        <div className="lead-kicker-row">
          <span className="lead-sq" aria-hidden />
          <p className="lead-kicker">
            {linkable ? (
              <Link href={href} className="lead-kicker-link">
                Original report
              </Link>
            ) : (
              "Original report"
            )}
          </p>
          <p className="lead-dateline">{formatShortDate(lead.published_at)}</p>
        </div>

        <h1 className="lead-hed">
          {linkable ? <Link href={href}>{lead.title}</Link> : lead.title}
        </h1>
        {lead.dek ? <p className="lead-dek">{lead.dek}</p> : null}

        {hasPhoto ? (
          <figure className="lead-figure">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lead.image_url!}
              alt=""
              className="lead-figure-img"
            />
            {caption ? (
              <figcaption className="lead-figure-cap">{caption}</figcaption>
            ) : null}
          </figure>
        ) : (
          <div className="lead-fallback" aria-hidden>
            <div className="lead-fallback-rule" />
            <p className="lead-fallback-mark">traverse.news</p>
            <div className="lead-fallback-rule" />
          </div>
        )}
      </div>
    </article>
  );
}
