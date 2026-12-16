import Link from "next/link";
import { notFound } from "next/navigation";
import { MorningLetter } from "@/components/MorningLetter";
import { PublicShell } from "@/components/PublicShell";
import {
  formatEmailEditionLabel,
  isValidEmailEditionDate,
} from "@/lib/email-editions";
import { publicPageMeta } from "@/lib/page-meta";
import {
  getEmailArchiveSnapshot,
  getOriginalsSnapshot,
} from "@/lib/public-snapshots";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ date: string }> };

export async function generateMetadata({ params }: Props) {
  const { date } = await params;
  if (!isValidEmailEditionDate(date)) {
    return publicPageMeta("Morning email");
  }
  return publicPageMeta(`Morning email · ${formatEmailEditionLabel(date)}`, {
    canonicalPath: `/email/${date}`,
  });
}

export default async function EmailEditionPage({ params }: Props) {
  const { date } = await params;
  if (!isValidEmailEditionDate(date)) notFound();

  const [snap, originals] = await Promise.all([
    getEmailArchiveSnapshot(),
    getOriginalsSnapshot(),
  ]);
  const letter = snap.letters.find((l) => l.date === date);
  if (!letter) {
    return (
      <PublicShell active="/" header="compact">
        <div className="mx-auto max-w-2xl">
          <p className="text-sm text-muted">
            <Link href="/email/archive" className="font-bold text-teal">
              ← Past mornings
            </Link>
          </p>
          <h1 className="mt-3 font-serif text-3xl text-ink">
            No letter that morning
          </h1>
          <p className="mt-2 text-[#444]">
            Nothing was captured for {formatEmailEditionLabel(date)}. We do not
            invent a letter after the fact.
          </p>
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell active="/" header="compact">
      <div className="mx-auto max-w-2xl">
        <div className="flex flex-wrap items-baseline justify-end gap-3">
          <Link
            href="/email/archive"
            className="text-sm font-bold text-teal underline-offset-2 hover:underline"
          >
            Past mornings
          </Link>
        </div>
        <div className="mt-4">
          <MorningLetter
            letter={letter}
            mode="archive"
            publishedOriginalBySlug={originals.bySlug}
          />
        </div>
      </div>
    </PublicShell>
  );
}
