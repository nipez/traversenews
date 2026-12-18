import { NextResponse } from "next/server";
import { isDeskRequestAuthed } from "@/lib/auth";
import {
  getAppData,
  getEmailEdition,
  getEmailLetterPreview,
  getEmailLetterSend,
  ensureEmailEditionWeatherLine,
  markEmailLetterPreviewed,
  markEmailLetterSent,
  setEmailEditionAround,
  snapshotTodaysEmailEdition,
} from "@/lib/data/store";
import { normalizeDeskAroundSelection } from "@/lib/desk-letter-cards";
import { emailDetroitDateKey } from "@/lib/email-editions";
import {
  buildMorningLetter,
  isDetroitSunday,
  pickLetterSchoolDate,
  previewLetterSubject,
  resolveLetterRecipients,
  resolvePreviewLetterRecipients,
} from "@/lib/email-letter";
import {
  decideAutoPreview,
} from "@/lib/email-letter-auto-preview";
import { deliverMorningLetterEmails } from "@/lib/email-letter-resend-batch";
import {
  isSecondLiveSendBlocked,
  resolveDeskLetterSendMode,
  SECOND_LIVE_SEND_ERROR,
} from "@/lib/email-letter-send-mode";
import { runPull } from "@/lib/pull/run";
import { getSite } from "@/lib/sites";

export const dynamic = "force-dynamic";

async function getResendApiKey(): Promise<string | null> {
  const processKey = process.env.RESEND_API_KEY?.trim();
  if (processKey) return processKey;

  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const context = await getCloudflareContext({ async: true });
    const bindingKey = (
      context.env as CloudflareEnv | undefined
    )?.RESEND_API_KEY?.trim();
    if (bindingKey) return bindingKey;
  } catch {
    // Cloudflare context unavailable during some Next.js build steps.
  }

  return null;
}

/**
 * Send today's morning letter via Resend (Worker cron preview + Desk live).
 *
 * Body (mode is required — empty `{}` is rejected; incident 2026-09-22):
 * - `{ preview: true }` or `{ mode: "preview" }` — Nick-only preview
 *   (`Preview · ` subject). Uses today’s stored `email_editions` row when present.
 * - `{ preview: true, auto: true }` — Worker cron path. Skips (no mark) when
 *   outside Detroit 8:00–9:00, or when lead/Around are not Desk-locked.
 *   Manual Desk preview omits `auto` and can still mail an unlocked mix.
 * - `{ live: true, preview: false }` or `{ mode: "live" }` — full subscriber
 *   list; marks morning_letter_sent.
 * - `{ around: EmailStoryCard[] }` — Desk Preview/Send locks this exact Around
 *   slate before mailing (same as POST /api/desk/email/cards). Worker cron
 *   omits `around` and mails the stored/locked row.
 * - `{ confirm_second_live: true }` — required override to live-send again
 *   after a successful live archive for today (otherwise 409).
 * - `{ force: true }` — re-run Nick-only preview after already_previewed
 *   (does not bypass the live double-send guard).
 * - `{ rebuild: true }` — pull + recapture today’s letter before mailing
 *   (clobbers a restage). Default is to mail the stored snapshot. When
 *   `around` is also set, the Desk slate is re-applied after rebuild.
 *
 * Auth: Desk cookie OR Authorization: Bearer <DESK_IMPORT_TOKEN|DEV_DESK_PASSWORD>
 *
 * Hard rule: never attach anything. Do not include `attachments`, calendar
 * parts, `scheduled_at` file payloads, or an empty `attachments: []` key in
 * the Resend JSON - omit the field entirely. Payload is only
 * from / to / reply_to / subject / html / text.
 *
 * Privacy: Resend batch API (`POST /emails/batch`) with up to 100 items per
 * request — each item has `to: [thatEmail]` only (personalized unsubscribe).
 * Never blast the full list in a single `to` / `cc` / `bcc`. Pause between
 * chunks when the list exceeds 100; retry 429 with backoff.
 *
 * Note: Nick (DESK_LETTER_FALLBACK) is on the live list, so an explicit
 * preview after a live send can mean a second inbox hit for him.
 */
export async function POST(request: Request) {
  if (!(await isDeskRequestAuthed(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    force?: unknown;
    preview?: unknown;
    live?: unknown;
    mode?: unknown;
    auto?: unknown;
    confirm_second_live?: unknown;
    rebuild?: unknown;
    around?: unknown;
  };

  const modeResult = resolveDeskLetterSendMode(body);
  if (!modeResult.ok) {
    return NextResponse.json(
      { ok: false, error: modeResult.error },
      { status: 400 },
    );
  }

  const preview = modeResult.mode === "preview";
  const force = body.force === true;
  const auto = body.auto === true;
  const confirmSecondLive = body.confirm_second_live === true;
  const rebuild = body.rebuild === true;
  const hasAround = Object.prototype.hasOwnProperty.call(body, "around");

  if (!preview && getSite().letterPreviewOnly) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "This city is preview-only until a cultivator is live. Send { preview: true }.",
      },
      { status: 403 },
    );
  }

  if (isDetroitSunday()) {
    return NextResponse.json({ ok: true, skipped: "sunday" });
  }

  const today = emailDetroitDateKey();

  // Desk Preview/Send always ships the visible picker slate. Persist it before
  // already_previewed / already_sent short-circuits so a second click still
  // locks the mix for live (Worker cron omits `around`).
  let deskAroundLocked = false;
  if (hasAround) {
    if (body.around === null) {
      return NextResponse.json(
        {
          error:
            "Send cannot reset Around. Use POST /api/desk/email/cards with around: null.",
        },
        { status: 400 },
      );
    }
    const parsed = normalizeDeskAroundSelection(body.around);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const lockedEdition = await setEmailEditionAround(parsed.around);
    deskAroundLocked = Boolean(lockedEdition.around_locked);
  }

  if (preview) {
    // Worker cron only: wait for a Desk-locked mix inside Detroit 8:00–9:00.
    // Manual Desk preview omits auto and is unchanged. Locking never sends.
    // force bypasses already_previewed only — never the lock/window gates.
    if (auto) {
      const storedForAuto = await getEmailEdition(today);
      const decision = decideAutoPreview({
        edition: storedForAuto,
        alreadyPreviewed:
          !force && Boolean(await getEmailLetterPreview(today)),
      });
      if (!decision.attempt) {
        return NextResponse.json({
          ok: true,
          skipped: decision.reason,
          preview: true,
          auto: true,
          date: today,
          around: storedForAuto?.around ?? [],
          around_locked: Boolean(
            storedForAuto?.around_locked ?? deskAroundLocked,
          ),
          lead_locked: Boolean(storedForAuto?.lead_locked),
        });
      }
    } else if (!force && (await getEmailLetterPreview(today))) {
      const stored = await getEmailEdition(today);
      return NextResponse.json({
        ok: true,
        already_previewed: true,
        preview: true,
        date: today,
        around: stored?.around ?? [],
        around_locked: Boolean(stored?.around_locked ?? deskAroundLocked),
      });
    }
  } else if (
    isSecondLiveSendBlocked(
      Boolean(await getEmailLetterSend(today)),
      confirmSecondLive,
    )
  ) {
    const stored = await getEmailEdition(today);
    return NextResponse.json(
      {
        ok: false,
        error: SECOND_LIVE_SEND_ERROR,
        already_sent: true,
        date: today,
        around: stored?.around ?? [],
        around_locked: Boolean(stored?.around_locked ?? deskAroundLocked),
      },
      { status: 409 },
    );
  }

  // Prefer today’s stored / restaged letter. runPull also snapshots and would
  // clobber a Desk restage — only pull+recapture when missing or rebuild.
  // Locked Around (including a Desk slate just persisted above) survives
  // snapshotTodaysEmailEdition the same way subject_override does.
  let stored = await getEmailEdition(today);
  let edition = stored && !rebuild ? stored : null;
  if (!edition) {
    await runPull();
    edition =
      (await getEmailEdition(today)) ?? (await snapshotTodaysEmailEdition());
    // Rebuild/pull may have run after Desk around was set; re-apply so mail
    // matches the picker even if something cleared mid-flight.
    if (hasAround && body.around !== null) {
      const parsed = normalizeDeskAroundSelection(body.around);
      if (parsed.ok) {
        edition = await setEmailEditionAround(parsed.around);
        deskAroundLocked = Boolean(edition.around_locked);
      }
    }
    stored = edition;
  }
  edition = await ensureEmailEditionWeatherLine(edition);

  const data = await getAppData();
  const school = pickLetterSchoolDate(data.schools ?? []);
  const recipients = preview
    ? resolvePreviewLetterRecipients()
    : resolveLetterRecipients(data.subscribers ?? []);
  const apiKey = await getResendApiKey();

  // Subject is shared; html/text are rebuilt per recipient for unsubscribe.
  const subjectLetter = buildMorningLetter(edition, { school });
  const subject = preview
    ? previewLetterSubject(subjectLetter.subject)
    : subjectLetter.subject;

  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "RESEND_API_KEY is not set on the Worker. Letter was not sent.",
        date: edition.date,
        subject,
        preview,
      },
      { status: 500 },
    );
  }

  const site = getSite();
  const delivery = await deliverMorningLetterEmails({
    apiKey,
    preview,
    recipients,
    subject,
    fromName: site.emailFromName,
    fromAddress: site.emailFromAddress,
    buildPersonalized: (email) => {
      const letter = buildMorningLetter(edition, {
        school,
        unsubscribeEmail: email,
      });
      return { html: letter.html, text: letter.text };
    },
  });

  const recipientCount = recipients.length;

  if (!delivery.ok) {
    return NextResponse.json(
      {
        error: delivery.error,
        date: edition.date,
        subject,
        recipient_count: recipientCount,
        sent_count: delivery.sentCount,
        failed_count: delivery.failedCount,
        preview,
      },
      { status: 502 },
    );
  }

  if (delivery.mark === "preview") {
    // Preview must not flip morning_letter_sent — Desk can still send live.
    await markEmailLetterPreviewed(edition.date, delivery.record);
  } else {
    await markEmailLetterSent(edition.date, delivery.record);
  }

  return NextResponse.json({
    ok: true,
    date: edition.date,
    subject,
    recipient_count: recipientCount,
    sent_count: delivery.sentCount,
    failed_count: delivery.failedCount,
    resend_id: delivery.firstResendId,
    archive_url: `/email/${edition.date}`,
    preview,
    used_stored: Boolean(stored && !rebuild),
    around: edition.around,
    around_locked: Boolean(edition.around_locked),
  });
}

export async function GET() {
  return NextResponse.json(
    { error: "Method not allowed. Morning letter send is POST only." },
    { status: 405 },
  );
}
