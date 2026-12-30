import Image from "next/image";
import Link from "next/link";
import { NavInkBar } from "@/components/NavInkBar";
import { Wordmark } from "@/components/Wordmark";
import { formatHeaderDate } from "@/lib/dates";
import { getSite, siteWordmark } from "@/lib/sites";

export function SiteHeader({
  active = "/",
  variant = "compact",
  weatherLine = null,
  heroSrc = null,
  heroAlt = null,
  heroDek = null,
}: {
  active?: string;
  variant?: "hero" | "compact";
  /** One-glance weather under the hero dek (hero only). */
  weatherLine?: string | null;
  /** Desk-set homepage photo; empty string keeps the shipped masthead. */
  heroSrc?: string | null;
  heroAlt?: string | null;
  /** Desk-set homepage tagline. */
  heroDek?: string | null;
}) {
  const site = getSite();
  const photoSrc = heroSrc?.trim() || site.hero.src;
  const photoAlt = heroAlt?.trim() || site.hero.alt;
  const dek = heroDek?.trim() || site.hero.dek;
  if (variant === "hero") {
    return (
      <header className="site-header-hero">
        <div className="hero-photo">
          {photoSrc ? (
            <Image
              src={photoSrc}
              alt={photoAlt}
              fill
              priority
              className="hero-photo-img"
              sizes="100vw"
            />
          ) : (
            <div
              className="hero-photo-img"
              style={{
                background:
                  "linear-gradient(160deg, #1c3d38 0%, #3d5c4a 45%, #8a9a6a 100%)",
              }}
              aria-hidden
            />
          )}
          <div className="hero-photo-scrim" aria-hidden />
          <div className="hero-photo-frame">
            <div className="hero-top">
              <p className="hero-meta">{site.hero.dateline}</p>
              <p className="hero-meta hero-meta-date">{formatHeaderDate()}</p>
            </div>
            <div className="hero-bottom">
              <Link href="/" className="hero-wordmark" aria-label={siteWordmark()}>
                <Wordmark tone="cream" />
              </Link>
              <p className="hero-dek">{dek}</p>
              {weatherLine ? (
                <p className="hero-weather">{weatherLine}</p>
              ) : null}
            </div>
          </div>
        </div>

        <NavInkBar active={active} siteName={siteWordmark()} />
      </header>
    );
  }

  return (
    <header className="site-header-interior">
      <div className="interior-mast">
        <Link href="/" className="interior-wordmark">
          <Wordmark />
        </Link>
      </div>
      <NavInkBar active={active} siteName={siteWordmark()} />
    </header>
  );
}
