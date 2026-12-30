import { formatEmailEditionLabel } from "@/lib/email-editions";
import { detroitDateKey } from "@/lib/editions";
import type {
  EmailEditionSnapshot,
  EmailLetterSendRecord,
  EmailStoryCard,
} from "@/lib/types";

const DETROIT = "America/Detroit";

/** Live send marker: `sent_at` and/or `resend_id`. Preview records do not count. */
export function emailLetterWasSent(
  record:
    | (EmailLetterSendRecord & { sent_count?: number })
    | null
    | undefined,
): boolean {
  if (!record) return false;
  if (typeof record.sent_at === "string" && record.sent_at.trim()) return true;
  if (typeof record.resend_id === "string" && record.resend_id.trim()) {
    return true;
  }
  if (typeof record.sent_count === "number" && record.sent_count > 0) {
    return true;
  }
  return false;
}

export function formatLetterSentAt(sentAt: string): string {
  const t = new Date(sentAt);
  if (!Number.isFinite(t.getTime())) return sentAt;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: DETROIT,
    hour: "numeric",
    minute: "2-digit",
  }).format(t);
}

/**
 * Footer suffix for a public archive letter. Sent copies never say
 * “Archive copy (not sent)”.
 */
export function archiveLetterStatusSuffix(options: {
  wasSent: boolean;
  sentAt?: string | null;
}): string {
  if (options.wasSent) {
    const at = options.sentAt?.trim();
    return at ? ` · Sent ${formatLetterSentAt(at)}` : " · Sent";
  }
  return " · Archive copy (not sent)";
}

export function emailLeadIsDeskOriginal(
  lead: Pick<EmailStoryCard, "desk_original"> | null | undefined,
): boolean {
  return lead?.desk_original === true;
}

export function editionLeadIsOriginal(
  lead: { is_original?: boolean } | null | undefined,
): boolean {
  return lead?.is_original === true;
}

export function emailEditionPageHeading(date: string): string {
  return `Morning letter · ${formatEmailEditionLabel(date)}`;
}

export function emailEditionMetaDescription(
  letter: EmailEditionSnapshot | null | undefined,
  fallback: string,
): string {
  const title = letter?.lead?.title?.trim();
  const dek = letter?.lead?.dek?.trim();
  if (title && dek) return `${title} — ${dek}`;
  if (title) return title;
  if (dek) return dek;
  return fallback;
}

export type ArchiveMonthGroup<T extends { date: string }> = {
  monthKey: string;
  label: string;
  current: boolean;
  items: T[];
};

export function formatArchiveMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return monthKey;
  const utc = new Date(Date.UTC(y, m - 1, 1, 17, 0, 0));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: DETROIT,
    month: "long",
    year: "numeric",
  }).format(utc);
}

/** Newest-first items → month buckets. Current Detroit month is marked current. */
export function groupArchiveByMonth<T extends { date: string }>(
  items: T[],
  now = new Date(),
): ArchiveMonthGroup<T>[] {
  const currentMonth = detroitDateKey(now).slice(0, 7);
  const groups: ArchiveMonthGroup<T>[] = [];
  const index = new Map<string, ArchiveMonthGroup<T>>();
  for (const item of items) {
    const monthKey = item.date.slice(0, 7);
    let group = index.get(monthKey);
    if (!group) {
      group = {
        monthKey,
        label: formatArchiveMonthLabel(monthKey),
        current: monthKey === currentMonth,
        items: [],
      };
      index.set(monthKey, group);
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}
