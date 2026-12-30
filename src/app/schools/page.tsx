import Link from "next/link";
import { DeskRail } from "@/components/DeskRail";
import { JsonLd } from "@/components/JsonLd";
import { MobileInlineSignup } from "@/components/MobileInlineSignup";
import { PublicShell } from "@/components/PublicShell";
import { SchoolClosingsPanel } from "@/components/SchoolClosingsPanel";
import { SchoolsBreaksStrip } from "@/components/SchoolsBreaksStrip";
import { SchoolsDistrictToggle } from "@/components/SchoolsDistrictToggle";
import {
  buildSchoolsFaqItems,
  SchoolsFaq,
} from "@/components/SchoolsFaq";
import { SectionHero } from "@/components/SectionHero";
import { formatShortDate } from "@/lib/dates";
import {
  breadcrumbListJsonLd,
  faqPageJsonLd,
  schoolsHubJsonLd,
} from "@/lib/json-ld";
import {
  publicMetaDescriptions,
  publicPageMeta,
  publicTitleSegments,
} from "@/lib/page-meta";
import {
  getSchoolsSnapshot,
  getSectionHeadersSnapshot,
} from "@/lib/public-snapshots";
import {
  schoolClosingStatusLabel,
  schoolClosingsForDisplay,
  selectSchoolBreakHighlights,
} from "@/lib/school-closings";
import { getSite } from "@/lib/sites";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return publicPageMeta(publicTitleSegments().schools, {
    description: publicMetaDescriptions().schools,
    canonicalPath: "/schools",
  });
}

export default async function SchoolsPage() {
  const snap = await getSchoolsSnapshot();
  const headers = await getSectionHeadersSnapshot();
  const site = getSite();
  const title = publicTitleSegments().schools;
  const description = publicMetaDescriptions().schools;
  const closingsState = snap.closings ?? null;
  const { today, closings } = schoolClosingsForDisplay(closingsState);
  const active = today ? (closings?.entries ?? []) : [];
  const hasLiveClosings = active.length > 0;
  const closingSummary = hasLiveClosings
    ? active
        .map(
          (e) =>
            `${e.district} (${schoolClosingStatusLabel(e.status)}${
              e.note ? ` — ${e.note}` : ""
            })`,
        )
        .join("; ")
    : null;

  const flat = snap.districts.flatMap((d) =>
    d.months.flatMap((m) =>
      m.items.map((item) => ({
        title: item.title,
        starts_at: item.starts_at,
        district: item.district || d.district,
      })),
    ),
  );
  // TCAPS labels spring as "Spring Recess"; GTACS uses "spring break".
  // Prefer TCAPS rows for the TCAPS FAQ question — never answer with
  // another district's dates when TCAPS is on the calendar.
  const springHits = selectSchoolBreakHighlights(flat, 20).filter((i) =>
    /spring\s*(break|recess)/i.test(i.title),
  );
  const tcapsSpring = springHits.filter((i) => i.district === "TCAPS");
  const preferredSpring =
    tcapsSpring.length > 0 ? tcapsSpring : springHits;
  const springBreakHint =
    preferredSpring.length > 0
      ? preferredSpring
          .map((i) => {
            const when = i.ends_at
              ? `${formatShortDate(i.starts_at)} – ${formatShortDate(i.ends_at)}`
              : formatShortDate(i.starts_at);
            return `${i.district}: ${i.title} (${when})`;
          })
          .join(". ") + "."
      : null;

  const faqs = buildSchoolsFaqItems({
    place: site.place,
    hasLiveClosings,
    closingSummary,
    springBreakHint,
  });

  return (
    <PublicShell active="/schools" header="compact">
      <JsonLd
        data={breadcrumbListJsonLd([
          { name: "Today", path: "/" },
          { name: "Schools", path: "/schools" },
        ])}
      />
      <JsonLd
        data={schoolsHubJsonLd({
          name: title,
          description,
        })}
      />
      <JsonLd data={faqPageJsonLd(faqs)} />
      <SectionHero
        kicker="Parents"
        title="Schools"
        header={headers.headers.schools}
        dek="TCAPS and Grand Traverse-area closings, snow days, and district calendars — half days, no-school, conferences, and breaks."
      />
      <div className="about-layout schools-layout">
        <div className="about-essay schools-main">
          <p className="schools-intro">
            Closings and snow days for Traverse City area schools, important
            dates for TCAPS and nearby districts, and school board coverage
            that also appears in{" "}
            <Link href="/civic">Civic</Link> and{" "}
            <Link href="/">today&apos;s paper</Link>. Scroll for today&apos;s
            closings, then district calendars — full PDFs stay on the
            districts&apos; sites.
          </p>
          <SchoolClosingsPanel
            state={closingsState}
            place={site.place}
          />
          <SchoolsBreaksStrip districts={snap.districts} />
          <h2 className="schools-calendar-hed">District calendars</h2>
          <p className="schools-calendar-dek">
            Official important dates only. Full calendars link out — we do not
            host PDFs.
          </p>
          <SchoolsDistrictToggle districts={snap.districts} />
          <SchoolsFaq items={faqs} />
          <MobileInlineSignup pitch="schools" />
        </div>

        <DeskRail active="/schools" signupPitch="schools" />
      </div>
    </PublicShell>
  );
}
