import Link from "next/link";
import { notFound } from "next/navigation";
import { MorningLetter } from "@/components/MorningLetter";
import { MorningScanSignup } from "@/components/MorningScanSignup";
import { PublicShell } from "@/components/PublicShell";
import { getEmailEdition, getEmailLetterSend } from "@/lib/data/store";
import {
  emailEditionMetaDescription,
  emailEditionPageHeading,
  emailLetterWasSent,
} from "@/lib/email-archive";
import {
  formatEmailEditionLabel,
  isValidEmailEditionDate,
} from "@/lib/email-editions";
import { publicMetaDescriptions, publicPageMeta } from "@/lib/page-meta";
import {
  getEmailArchiveSnapshot,
  getOriginalsSnapshot,
  writeEmailPublicSnapshots,
} from "@/lib/public-snapshots";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ date: string }> };

async function letterForDate(date: string) {
  const snap = await getEmailArchiveSnapshot();
  let letter = snap.letters.find((l) => l.date === date) ?? null;
  if (!letter) {
    const stored = await getEmailEdition(date);
    if (stored) letter = stored;
  }
  return { snap, letter };
}

export async function generateMetadata({ params }: Props) {
  const { date } = await params;
  if (!isValidEmailEditionDate(date)) {
    return publicPageMeta("Morning email");
  }
  const { letter } = await letterForDate(date);
  return publicPageMeta(`Morning email · ${formatEmailEditionLabel(date)}`, {
    canonicalPath: `/email/${date}`,
    description: emailEditionMetaDescription(
      letter,
      publicMetaDescriptions().email,
    ),
  });
}

export default async function EmailEditionPage({ params }: Props) {
  const { date } = await params;
  if (!isValidEmailEditionDate(date)) notFound();

  const [originals, loaded] = await Promise.all([
    getOriginalsSnapshot(),
    letterForDate(date),
  ]);
  const { snap } = loaded;
  const letter = loaded.letter;

  // Heal stale public:email-archive:v1 from app_data when a captured edition
  // exists but the public mirror never refreshed (concurrent write skip /
  // Worker 1102 during full snapshot rebuild). Never invent a letter.
  if (!snap.letters.find((l) => l.date === date) && letter) {
    try {
      const { loadStore } = await import("@/lib/data/store");
      const data = await loadStore();
      await writeEmailPublicSnapshots(data);
    } catch {
      // Serving the stored edition is enough for this request.
    }
  }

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

  const sendRecord =
    snap.sends != null
      ? (snap.sends[date] ?? null)
      : await getEmailLetterSend(date);
  const wasSent = emailLetterWasSent(sendRecord);

  return (
    <PublicShell active="/" header="compact">
      <div className="mx-auto max-w-2xl">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="font-serif text-3xl text-ink md:text-4xl">
            {emailEditionPageHeading(date)}
          </h1>
          <Link
            href="/email/archive"
            className="text-sm font-bold text-teal underline-offset-2 hover:underline"
          >
            Past mornings
          </Link>
        </div>
        <div className="mt-4">
          <MorningScanSignup variant="banner" pitch="archive" />
        </div>
        <div className="mt-4">
          <MorningLetter
            letter={letter}
            mode="archive"
            publishedOriginalBySlug={originals.bySlug}
            wasSent={wasSent}
            sentAt={sendRecord?.sent_at ?? null}
          />
        </div>
        <div className="mt-6">
          <MorningScanSignup variant="banner" pitch="archive" />
        </div>
      </div>
    </PublicShell>
  );
}
