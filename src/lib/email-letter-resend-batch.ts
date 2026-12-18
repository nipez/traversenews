/**
 * Resend batch delivery for the morning letter.
 *
 * Privacy hard rule (incident: list leak via multi-address to/cc/bcc):
 * every batch item has exactly one `to: [email]`, personalized html/text,
 * and never includes `cc`, `bcc`, or `attachments`.
 *
 * https://resend.com/docs/api-reference/emails/send-batch-emails
 */

export const RESEND_BATCH_MAX = 100;
/** Pause between successive batch HTTP calls (multi-chunk sends). */
export const RESEND_BATCH_CHUNK_GAP_MS = 200;
/** Retry a 429 this many times after the first attempt (500ms, then 1s). */
export const RESEND_429_MAX_RETRIES = 2;

export const RESEND_BATCH_URL = "https://api.resend.com/emails/batch";

/** One Resend batch email — fields limited to the morning-letter allowlist. */
export type MorningLetterResendItem = {
  from: string;
  to: [string];
  reply_to: string;
  subject: string;
  html: string;
  text: string;
};

export type ResendBatchSendResult = {
  sentCount: number;
  failedCount: number;
  firstResendId: string | null;
};

export type MorningLetterMarkKind = "preview" | "sent" | "none";

export type MorningLetterDeliveryRecord = {
  sent_at: string;
  resend_id?: string;
  subject: string;
};

export type MorningLetterDeliveryOutcome =
  | {
      ok: true;
      sentCount: number;
      failedCount: 0;
      firstResendId: string | null;
      mark: "preview" | "sent";
      record: MorningLetterDeliveryRecord;
    }
  | {
      ok: false;
      sentCount: number;
      failedCount: number;
      firstResendId: string | null;
      mark: "none";
      error: string;
    };

type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  },
) => Promise<{
  ok: boolean;
  status: number;
  text(): Promise<string>;
}>;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Split items into Resend-sized chunks (max 100 per request).
 * 205 recipients → [100, 100, 5].
 */
export function chunkResendBatchItems<T>(
  items: readonly T[],
  size: number = RESEND_BATCH_MAX,
): T[][] {
  if (size <= 0) {
    throw new Error("Resend batch chunk size must be positive");
  }
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Build one safe batch item: single recipient, no cc/bcc/attachments keys.
 */
export function buildMorningLetterResendItem(args: {
  fromName: string;
  fromAddress: string;
  email: string;
  subject: string;
  html: string;
  text: string;
}): MorningLetterResendItem {
  const email = args.email.trim();
  if (!email || !email.includes("@")) {
    throw new Error("Morning letter Resend item requires a valid email");
  }

  // Object literal only — never add attachments, cc, or bcc.
  const item: MorningLetterResendItem = {
    from: `${args.fromName} <${args.fromAddress}>`,
    to: [email],
    reply_to: args.fromAddress,
    subject: args.subject,
    html: args.html,
    text: args.text,
  };

  assertSafeMorningLetterResendItem(item);
  return item;
}

/** Runtime / test guard: one `to`, no leakage fields. */
export function assertSafeMorningLetterResendItem(
  item: MorningLetterResendItem | Record<string, unknown>,
): void {
  const keys = Object.keys(item);
  for (const forbidden of ["cc", "bcc", "attachments"]) {
    if (keys.includes(forbidden)) {
      throw new Error(
        `Morning letter Resend item must omit ${forbidden} (got key present)`,
      );
    }
  }

  const to = (item as { to?: unknown }).to;
  if (!Array.isArray(to) || to.length !== 1 || typeof to[0] !== "string") {
    throw new Error(
      "Morning letter Resend item must have exactly one recipient in to: [email]",
    );
  }
  if (!to[0].includes("@")) {
    throw new Error("Morning letter Resend item to[0] must be an email");
  }
}

/**
 * Whether a successful delivery should mark preview, live sent, or neither.
 * Any failure → none (caller must not mark).
 */
export function resolveMorningLetterMarkKind(
  preview: boolean,
  result: Pick<ResendBatchSendResult, "sentCount" | "failedCount">,
): MorningLetterMarkKind {
  if (result.failedCount > 0 || result.sentCount === 0) return "none";
  return preview ? "preview" : "sent";
}

export function morningLetterDeliveryErrorMessage(
  preview: boolean,
  sentCount: number,
  failedCount: number,
): string {
  if (sentCount === 0) {
    return preview
      ? "Resend rejected every preview delivery. Preview was not marked sent."
      : "Resend rejected every delivery. Letter was not marked sent.";
  }
  return preview
    ? `Some preview deliveries failed (${sentCount} sent, ${failedCount} failed). Preview was not marked sent.`
    : `Some deliveries failed (${sentCount} sent, ${failedCount} failed). Letter was not marked sent.`;
}

/**
 * Send personalized morning-letter items via Resend batch API.
 * Chunks at 100, pauses between chunks, retries HTTP 429 with backoff.
 */
export async function sendMorningLetterResendBatches(args: {
  apiKey: string;
  items: MorningLetterResendItem[];
  fetchImpl?: FetchLike;
  sleepImpl?: (ms: number) => Promise<void>;
}): Promise<ResendBatchSendResult> {
  const fetchImpl = args.fetchImpl ?? (fetch as FetchLike);
  const sleepImpl = args.sleepImpl ?? sleep;

  if (args.items.length === 0) {
    return { sentCount: 0, failedCount: 0, firstResendId: null };
  }

  for (const item of args.items) {
    assertSafeMorningLetterResendItem(item);
  }

  const chunks = chunkResendBatchItems(args.items, RESEND_BATCH_MAX);
  let sentCount = 0;
  let failedCount = 0;
  let firstResendId: string | null = null;

  for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
    if (chunkIndex > 0) {
      await sleepImpl(RESEND_BATCH_CHUNK_GAP_MS);
    }

    const chunk = chunks[chunkIndex]!;
    let chunkResult: { sent: number; failed: number; firstId: string | null };

    try {
      chunkResult = await sendOneResendBatchChunk({
        apiKey: args.apiKey,
        chunk,
        fetchImpl,
        sleepImpl,
      });
    } catch {
      chunkResult = { sent: 0, failed: chunk.length, firstId: null };
    }

    sentCount += chunkResult.sent;
    failedCount += chunkResult.failed;
    if (!firstResendId && chunkResult.firstId) {
      firstResendId = chunkResult.firstId;
    }
  }

  return { sentCount, failedCount, firstResendId };
}

/**
 * Build personalized payloads, send via batch, and decide mark preview/sent.
 * Does not touch storage itself — returns which mark (if any) the route should apply.
 */
export async function deliverMorningLetterEmails(args: {
  apiKey: string;
  preview: boolean;
  recipients: string[];
  subject: string;
  fromName: string;
  fromAddress: string;
  buildPersonalized: (email: string) => { html: string; text: string };
  fetchImpl?: FetchLike;
  sleepImpl?: (ms: number) => Promise<void>;
  nowIso?: () => string;
}): Promise<MorningLetterDeliveryOutcome> {
  const items = args.recipients.map((email) => {
    const personalized = args.buildPersonalized(email);
    return buildMorningLetterResendItem({
      fromName: args.fromName,
      fromAddress: args.fromAddress,
      email,
      subject: args.subject,
      html: personalized.html,
      text: personalized.text,
    });
  });

  const result = await sendMorningLetterResendBatches({
    apiKey: args.apiKey,
    items,
    fetchImpl: args.fetchImpl,
    sleepImpl: args.sleepImpl,
  });

  const mark = resolveMorningLetterMarkKind(args.preview, result);
  if (mark === "none") {
    return {
      ok: false,
      sentCount: result.sentCount,
      failedCount: result.failedCount,
      firstResendId: result.firstResendId,
      mark: "none",
      error: morningLetterDeliveryErrorMessage(
        args.preview,
        result.sentCount,
        result.failedCount,
      ),
    };
  }

  const record: MorningLetterDeliveryRecord = {
    sent_at: (args.nowIso ?? (() => new Date().toISOString()))(),
    subject: args.subject,
  };
  if (result.firstResendId) {
    record.resend_id = result.firstResendId;
  }

  return {
    ok: true,
    sentCount: result.sentCount,
    failedCount: 0,
    firstResendId: result.firstResendId,
    mark,
    record,
  };
}

async function sendOneResendBatchChunk(args: {
  apiKey: string;
  chunk: MorningLetterResendItem[];
  fetchImpl: FetchLike;
  sleepImpl: (ms: number) => Promise<void>;
}): Promise<{ sent: number; failed: number; firstId: string | null }> {
  const body = JSON.stringify(args.chunk);

  for (let attempt = 0; attempt <= RESEND_429_MAX_RETRIES; attempt++) {
    const response = await args.fetchImpl(RESEND_BATCH_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${args.apiKey}`,
        "Content-Type": "application/json",
        // Permissive: valid items send; invalids reported in `errors` with index.
        "x-batch-validation": "permissive",
      },
      body,
    });
    const responseBody = await response.text();

    if (response.ok) {
      return parseResendBatchSuccess(responseBody, args.chunk.length);
    }

    if (response.status === 429 && attempt < RESEND_429_MAX_RETRIES) {
      await args.sleepImpl(500 * (attempt + 1));
      continue;
    }

    return { sent: 0, failed: args.chunk.length, firstId: null };
  }

  return { sent: 0, failed: args.chunk.length, firstId: null };
}

function parseResendBatchSuccess(
  responseBody: string,
  expectedCount: number,
): { sent: number; failed: number; firstId: string | null } {
  let data: unknown[] = [];
  let errors: unknown[] = [];

  try {
    const parsed = JSON.parse(responseBody) as {
      data?: unknown;
      errors?: unknown;
    };
    if (Array.isArray(parsed.data)) data = parsed.data;
    if (Array.isArray(parsed.errors)) errors = parsed.errors;
  } catch {
    return { sent: 0, failed: expectedCount, firstId: null };
  }

  const ids: string[] = [];
  for (const entry of data) {
    if (
      entry &&
      typeof entry === "object" &&
      typeof (entry as { id?: unknown }).id === "string"
    ) {
      ids.push((entry as { id: string }).id);
    }
  }

  const failedFromErrors = errors.length;
  const sent = ids.length;
  // Missing slots (ok response but shorter data than expected, no error rows)
  // count as failed so we never under-report.
  const accounted = sent + failedFromErrors;
  const failed = failedFromErrors + Math.max(0, expectedCount - accounted);

  return {
    sent,
    failed,
    firstId: ids[0] ?? null,
  };
}
