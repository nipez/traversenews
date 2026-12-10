/**
 * Worker auto-preview gating for the morning letter.
 *
 * Cloudflare cron is UTC-only. The old single tick `0 12 * * 1-6` was 8:00am
 * America/Detroit in EDT and 7:00am in EST — that is why Nick saw ~7:00am
 * previews in winter. The Worker now fires every 15 minutes across the UTC
 * hours that cover Detroit 8:00–9:00 in both offsets, and this module decides
 * whether a given tick should attempt a Nick-only preview.
 *
 * Locking on Desk must not send mail. Auto preview waits until lead + Around
 * are locked, then sends once.
 */

import type { EmailEditionSnapshot } from "@/lib/types";

const DETROIT = "America/Detroit";

/** First auto-preview attempt: 8:00am America/Detroit. */
export const LETTER_AUTO_PREVIEW_START_MINUTE = 8 * 60;

/** Last auto-preview attempt (inclusive): 9:00am America/Detroit. */
export const LETTER_AUTO_PREVIEW_END_MINUTE = 9 * 60;

/**
 * Cron expression covering Detroit 8:00–9:00 in both EST and EDT.
 * Handler still wall-clock gates; ticks outside the Detroit window no-op.
 */
export const LETTER_AUTO_PREVIEW_CRON = "*/15 12-14 * * 1-6";

export type AutoPreviewSkipReason =
  | "outside_window"
  | "unlocked"
  | "already_previewed"
  | "sunday";

export type AutoPreviewDecision =
  | { attempt: true }
  | { attempt: false; reason: AutoPreviewSkipReason };

/** Minutes since local midnight in America/Detroit (0–1439). */
export function detroitMinutesSinceMidnight(at = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: DETROIT,
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  }).formatToParts(at);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return hour * 60 + minute;
}

/** True Mon–Sat 8:00–9:00am America/Detroit inclusive of both ends. */
export function isDetroitAutoPreviewWindow(at = new Date()): boolean {
  const minutes = detroitMinutesSinceMidnight(at);
  return (
    minutes >= LETTER_AUTO_PREVIEW_START_MINUTE &&
    minutes <= LETTER_AUTO_PREVIEW_END_MINUTE
  );
}

/** Desk has locked both the lead and the Around slate for today. */
export function isEmailEditionLockedForAutoPreview(
  edition: Pick<
    EmailEditionSnapshot,
    "lead" | "lead_locked" | "around" | "around_locked"
  > | null | undefined,
): boolean {
  if (!edition) return false;
  return Boolean(
    edition.lead_locked &&
      edition.lead &&
      edition.around_locked &&
      Array.isArray(edition.around),
  );
}

/**
 * Whether the Worker auto-preview path should mail Nick right now.
 * Does not send. Locking itself never triggers a send.
 */
export function decideAutoPreview(args: {
  at?: Date;
  isSunday?: boolean;
  edition: Pick<
    EmailEditionSnapshot,
    "lead" | "lead_locked" | "around" | "around_locked"
  > | null | undefined;
  alreadyPreviewed: boolean;
}): AutoPreviewDecision {
  if (args.isSunday) {
    return { attempt: false, reason: "sunday" };
  }
  if (!isDetroitAutoPreviewWindow(args.at ?? new Date())) {
    return { attempt: false, reason: "outside_window" };
  }
  if (!isEmailEditionLockedForAutoPreview(args.edition)) {
    return { attempt: false, reason: "unlocked" };
  }
  if (args.alreadyPreviewed) {
    return { attempt: false, reason: "already_previewed" };
  }
  return { attempt: true };
}

export function isLetterAutoPreviewCron(cron: string): boolean {
  return cron === LETTER_AUTO_PREVIEW_CRON;
}
