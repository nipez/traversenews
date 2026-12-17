import { DeskRail } from "@/components/DeskRail";
import { JsonLd } from "@/components/JsonLd";
import { MorningScanSignup } from "@/components/MorningScanSignup";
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
          .map(
            (i) =>
              `${i.district}: ${i.title} (${formatShortDate(i.starts_at)})`,
          )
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
      <JsonLd data={faqPageJsonLd(faqs)} />
      <SectionHero
        kicker="Parents"
        title="Schools"
        header={headers.headers.schools}
        dek="Closings and snow days for today, plus Important dates by district — half days, no-school, conferences, spring break, first and last day."
      />
      <MorningScanSignup variant="banner" pitch="schools" />
      <div className="about-layout schools-layout">
        <div className="about-essay schools-main">
          <SchoolClosingsPanel
            state={closingsState}
            place={site.place}
          />
          <SchoolsBreaksStrip districts={snap.districts} />
          <h2 className="schools-calendar-hed">District calendars</h2>
          <p className="schools-calendar-dek">
            Official Important dates only. Full calendars link out — we do not
            host PDFs.
          </p>
          <SchoolsDistrictToggle districts={snap.districts} />
          <SchoolsFaq items={faqs} />
        </div>

        <DeskRail active="/schools" signupPitch="schools" />
      </div>
    </PublicShell>
  );
}
