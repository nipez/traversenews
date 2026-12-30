import Link from "next/link";
import { ArchiveMonthGroups } from "@/components/ArchiveMonthGroups";
import { PublicShell } from "@/components/PublicShell";
import {
  emailLeadIsDeskOriginal,
  groupArchiveByMonth,
} from "@/lib/email-archive";
import { formatEmailEditionLabel } from "@/lib/email-editions";
import {
  publicMetaDescriptions,
  publicPageMeta,
  publicTitleSegments,
} from "@/lib/page-meta";
import { getEmailArchiveSnapshot } from "@/lib/public-snapshots";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return publicPageMeta(publicTitleSegments().emailArchive, {
    description: publicMetaDescriptions().emailArchive,
    canonicalPath: "/email/archive",
  });
}

export default async function EmailArchivePage() {
  const snap = await getEmailArchiveSnapshot();
  const editions = snap.letters;
  const groups = groupArchiveByMonth(editions);

  return (
    <PublicShell active="/" header="compact">
      <div className="mx-auto max-w-2xl">
        <p className="text-sm text-muted">
          <Link href="/email" className="font-bold text-teal">
            ← Morning email
          </Link>
        </p>
        <h1 className="mt-3 font-serif text-3xl text-ink md:text-4xl">
          Past mornings
        </h1>

        {editions.length === 0 ? (
          <p className="mt-10 text-sm text-muted">
            No letters archived yet. Desk can capture today with{" "}
            <code className="bg-paper-2 px-1">POST /api/desk/email/snapshot</code>
            .
          </p>
        ) : (
          <ArchiveMonthGroups groups={groups}>
            {(edition) => (
              <li key={edition.date} className="border-t border-rule py-4">
                <Link
                  href={`/email/${edition.date}`}
                  className="font-serif text-xl text-ink hover:text-teal"
                >
                  {formatEmailEditionLabel(edition.date)}
                </Link>
                {edition.lead?.title ? (
                  <p className="mt-1 font-serif text-base text-ink">
                    {edition.lead.title}
                  </p>
                ) : null}
                <p className="mt-1 text-sm text-muted">
                  {edition.around.length} headlines
                  {emailLeadIsDeskOriginal(edition.lead)
                    ? " · lead original"
                    : ""}
                  {edition.alerts.length
                    ? ` · ${edition.alerts.length} alert${edition.alerts.length === 1 ? "" : "s"}`
                    : ""}
                  {edition.tonight.length
                    ? ` · ${edition.tonight.length} coming up`
                    : ""}
                  {" · captured "}
                  {new Date(edition.captured_at).toLocaleString("en-US", {
                    timeZone: "America/Detroit",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </p>
              </li>
            )}
          </ArchiveMonthGroups>
        )}
      </div>
    </PublicShell>
  );
}
