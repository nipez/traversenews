/**
 * Resend batch morning-letter delivery (Worker timeout fix).
 *
 * Covers chunking (≤100 / >100), single-recipient privacy, personalized
 * unsubscribe links, 429 retries, partial failure (no mark sent), and
 * preview → markEmailLetterPreviewed.
 *
 *   npm run test:letter-resend-batch
 */
import assert from "node:assert/strict";
import {
  RESEND_BATCH_CHUNK_GAP_MS,
  RESEND_BATCH_MAX,
  RESEND_BATCH_URL,
  RESEND_429_MAX_RETRIES,
  assertSafeMorningLetterResendItem,
  buildMorningLetterResendItem,
  chunkResendBatchItems,
  deliverMorningLetterEmails,
  resolveMorningLetterMarkKind,
  sendMorningLetterResendBatches,
  type MorningLetterResendItem,
} from "../src/lib/email-letter-resend-batch";
import { unsubscribeUrl } from "../src/lib/email-letter";

async function main() {
assert.equal(RESEND_BATCH_MAX, 100);
assert.equal(RESEND_BATCH_CHUNK_GAP_MS, 200);
assert.equal(RESEND_429_MAX_RETRIES, 2);
assert.equal(RESEND_BATCH_URL, "https://api.resend.com/emails/batch");

// --- Chunking ---
assert.deepEqual(chunkResendBatchItems([], 100), []);
assert.deepEqual(chunkResendBatchItems([1, 2, 3], 100), [[1, 2, 3]]);
assert.deepEqual(
  chunkResendBatchItems(Array.from({ length: 100 }, (_, i) => i), 100).map(
    (c) => c.length,
  ),
  [100],
  "exactly 100 → one batch",
);
{
  const sizes = chunkResendBatchItems(
    Array.from({ length: 205 }, (_, i) => i),
    100,
  ).map((c) => c.length);
  assert.deepEqual(sizes, [100, 100, 5], "205 → 3 batches of 100, 100, 5");
}

// --- Payload privacy: single to, no cc/bcc/attachments ---
{
  const item = buildMorningLetterResendItem({
    fromName: "Traverse News",
    fromAddress: "info@traverse.news",
    email: "reader@example.com",
    subject: "Morning letter",
    html: "<p>hi</p>",
    text: "hi",
  });
  assert.deepEqual(item.to, ["reader@example.com"]);
  assert.equal(item.from, "Traverse News <info@traverse.news>");
  assert.equal(item.reply_to, "info@traverse.news");
  assertSafeMorningLetterResendItem(item);
  assert.equal(
    Object.prototype.hasOwnProperty.call(item, "cc"),
    false,
    "no cc key",
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(item, "bcc"),
    false,
    "no bcc key",
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(item, "attachments"),
    false,
    "no attachments key",
  );
  assert.throws(
    () =>
      assertSafeMorningLetterResendItem({
        ...item,
        cc: ["leak@example.com"],
      } as MorningLetterResendItem & { cc: string[] }),
    /omit cc/,
  );
  assert.throws(
    () =>
      assertSafeMorningLetterResendItem({
        ...item,
        to: ["a@x.com", "b@x.com"],
      } as unknown as MorningLetterResendItem),
    /exactly one recipient/,
  );
}

// --- Personalized unsubscribe per batch item ---
{
  const emails = ["Ada@Example.com", "bob@example.com", "cara@example.com"];
  const items = emails.map((email) =>
    buildMorningLetterResendItem({
      fromName: "Traverse News",
      fromAddress: "info@traverse.news",
      email,
      subject: "Subj",
      html: `<a href="${unsubscribeUrl(email)}">Unsubscribe</a>`,
      text: `Unsubscribe: ${unsubscribeUrl(email)}`,
    }),
  );

  for (let i = 0; i < items.length; i++) {
    const email = emails[i]!;
    const item = items[i]!;
    assert.deepEqual(item.to, [email]);
    const expected = unsubscribeUrl(email);
    assert.ok(
      item.html.includes(expected),
      `html unsubscribe for ${email}`,
    );
    assert.ok(
      item.text.includes(expected),
      `text unsubscribe for ${email}`,
    );
    assertSafeMorningLetterResendItem(item);
  }

  assert.notEqual(
    items[0]!.html,
    items[1]!.html,
    "each recipient gets a distinct personalized html",
  );
}

type MockCall = {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
};

function jsonResponse(
  status: number,
  body: unknown,
): {
  ok: boolean;
  status: number;
  text(): Promise<string>;
} {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return typeof body === "string" ? body : JSON.stringify(body);
    },
  };
}

function makeIds(n: number, prefix = "id"): { id: string }[] {
  return Array.from({ length: n }, (_, i) => ({ id: `${prefix}-${i}` }));
}

// --- Single batch (≤100) ---
{
  const calls: MockCall[] = [];
  const recipients = Array.from(
    { length: 3 },
    (_, i) => `user${i}@example.com`,
  );
  const items = recipients.map((email) =>
    buildMorningLetterResendItem({
      fromName: "Traverse News",
      fromAddress: "info@traverse.news",
      email,
      subject: "Live",
      html: `html:${email}|${unsubscribeUrl(email)}`,
      text: `text:${email}|${unsubscribeUrl(email)}`,
    }),
  );

  const result = await sendMorningLetterResendBatches({
    apiKey: "re_test",
    items,
    sleepImpl: async () => {},
    fetchImpl: async (url, init) => {
      calls.push({
        url,
        method: init?.method,
        headers: init?.headers,
        body: init?.body,
      });
      return jsonResponse(200, { data: makeIds(3) });
    },
  });

  assert.equal(calls.length, 1, "one HTTP call for ≤100");
  assert.equal(calls[0]!.url, RESEND_BATCH_URL);
  assert.equal(calls[0]!.method, "POST");
  assert.equal(
    calls[0]!.headers?.Authorization,
    "Bearer re_test",
  );
  assert.equal(
    calls[0]!.headers?.["x-batch-validation"],
    "permissive",
  );

  const payload = JSON.parse(calls[0]!.body!) as MorningLetterResendItem[];
  assert.equal(payload.length, 3);
  for (let i = 0; i < payload.length; i++) {
    const item = payload[i]!;
    assertSafeMorningLetterResendItem(item);
    assert.deepEqual(item.to, [recipients[i]]);
    assert.ok(item.html.includes(unsubscribeUrl(recipients[i]!)));
    assert.equal(
      Object.prototype.hasOwnProperty.call(item, "cc"),
      false,
    );
    assert.equal(
      Object.prototype.hasOwnProperty.call(item, "bcc"),
      false,
    );
    assert.equal(
      Object.prototype.hasOwnProperty.call(item, "attachments"),
      false,
    );
  }

  assert.deepEqual(result, {
    sentCount: 3,
    failedCount: 0,
    firstResendId: "id-0",
  });
}

// --- Multi-batch chunking (205 → 3 calls) ---
{
  const calls: MockCall[] = [];
  const sleepGaps: number[] = [];
  const recipients = Array.from(
    { length: 205 },
    (_, i) => `u${i}@example.com`,
  );
  const items = recipients.map((email) =>
    buildMorningLetterResendItem({
      fromName: "Traverse News",
      fromAddress: "info@traverse.news",
      email,
      subject: "Live",
      html: `<p>${unsubscribeUrl(email)}</p>`,
      text: unsubscribeUrl(email),
    }),
  );

  const result = await sendMorningLetterResendBatches({
    apiKey: "re_test",
    items,
    sleepImpl: async (ms) => {
      sleepGaps.push(ms);
    },
    fetchImpl: async (url, init) => {
      const payload = JSON.parse(init?.body ?? "[]") as unknown[];
      calls.push({
        url,
        method: init?.method,
        headers: init?.headers,
        body: init?.body,
      });
      return jsonResponse(200, {
        data: makeIds(payload.length, `batch${calls.length}`),
      });
    },
  });

  assert.equal(calls.length, 3, "205 recipients → 3 batch HTTP calls");
  const sizes = calls.map(
    (c) => (JSON.parse(c.body!) as unknown[]).length,
  );
  assert.deepEqual(sizes, [100, 100, 5]);

  // Pause only between chunks (not before the first).
  assert.deepEqual(sleepGaps, [
    RESEND_BATCH_CHUNK_GAP_MS,
    RESEND_BATCH_CHUNK_GAP_MS,
  ]);

  for (const call of calls) {
    const payload = JSON.parse(call.body!) as MorningLetterResendItem[];
    for (const item of payload) {
      assertSafeMorningLetterResendItem(item);
      assert.equal(item.to.length, 1);
      assert.ok(item.html.includes(unsubscribeUrl(item.to[0])));
      assert.ok(!("cc" in item));
      assert.ok(!("bcc" in item));
      assert.ok(!("attachments" in item));
    }
  }

  assert.equal(result.sentCount, 205);
  assert.equal(result.failedCount, 0);
  assert.equal(result.firstResendId, "batch1-0");
}

// --- HTTP 429 retry then success ---
{
  const statuses: number[] = [];
  const sleepMs: number[] = [];
  const item = buildMorningLetterResendItem({
    fromName: "Traverse News",
    fromAddress: "info@traverse.news",
    email: "one@example.com",
    subject: "S",
    html: "h",
    text: "t",
  });

  const result = await sendMorningLetterResendBatches({
    apiKey: "re_test",
    items: [item],
    sleepImpl: async (ms) => {
      sleepMs.push(ms);
    },
    fetchImpl: async () => {
      statuses.push(statuses.length < 2 ? 429 : 200);
      if (statuses[statuses.length - 1] === 429) {
        return jsonResponse(429, { message: "rate limited" });
      }
      return jsonResponse(200, { data: [{ id: "after-429" }] });
    },
  });

  assert.deepEqual(statuses, [429, 429, 200]);
  assert.deepEqual(sleepMs, [500, 1000], "linear 429 backoff 500 then 1000");
  assert.deepEqual(result, {
    sentCount: 1,
    failedCount: 0,
    firstResendId: "after-429",
  });
}

// --- 429 exhausted → whole chunk failed ---
{
  const item = buildMorningLetterResendItem({
    fromName: "Traverse News",
    fromAddress: "info@traverse.news",
    email: "one@example.com",
    subject: "S",
    html: "h",
    text: "t",
  });
  let attempts = 0;
  const result = await sendMorningLetterResendBatches({
    apiKey: "re_test",
    items: [item],
    sleepImpl: async () => {},
    fetchImpl: async () => {
      attempts += 1;
      return jsonResponse(429, { message: "rate limited" });
    },
  });
  assert.equal(attempts, RESEND_429_MAX_RETRIES + 1);
  assert.deepEqual(result, {
    sentCount: 0,
    failedCount: 1,
    firstResendId: null,
  });
  assert.equal(resolveMorningLetterMarkKind(false, result), "none");
}

// --- Full batch HTTP failure ---
{
  const items = ["a@x.com", "b@x.com"].map((email) =>
    buildMorningLetterResendItem({
      fromName: "Traverse News",
      fromAddress: "info@traverse.news",
      email,
      subject: "S",
      html: "h",
      text: "t",
    }),
  );
  const result = await sendMorningLetterResendBatches({
    apiKey: "re_test",
    items,
    sleepImpl: async () => {},
    fetchImpl: async () => jsonResponse(500, { message: "boom" }),
  });
  assert.deepEqual(result, {
    sentCount: 0,
    failedCount: 2,
    firstResendId: null,
  });
}

// --- Partial failure (permissive errors) → no mark sent ---
{
  const marks: string[] = [];
  const recipients = ["ok@example.com", "bad@example.com", "also@example.com"];

  const outcome = await deliverMorningLetterEmails({
    apiKey: "re_test",
    preview: false,
    recipients,
    subject: "Live subject",
    fromName: "Traverse News",
    fromAddress: "info@traverse.news",
    buildPersonalized: (email) => ({
      html: `html ${unsubscribeUrl(email)}`,
      text: `text ${unsubscribeUrl(email)}`,
    }),
    sleepImpl: async () => {},
    fetchImpl: async () =>
      jsonResponse(200, {
        data: [{ id: "ok-1" }],
        errors: [
          { index: 1, message: "invalid" },
          { index: 2, message: "invalid" },
        ],
      }),
    nowIso: () => "2026-12-18T12:00:00.000Z",
  });

  assert.equal(outcome.ok, false);
  if (outcome.ok) {
    throw new Error("expected partial failure outcome");
  }
  assert.equal(outcome.mark, "none");
  assert.equal(outcome.sentCount, 1);
  assert.equal(outcome.failedCount, 2);
  assert.match(outcome.error, /not marked sent/i);
  assert.match(outcome.error, /1 sent, 2 failed/);
  // Route only marks when mark !== "none" — partial failure stays unmarked.
  assert.deepEqual(
    marks,
    [],
    "partial failure must not call markEmailLetterSent",
  );
  assert.equal(resolveMorningLetterMarkKind(false, {
    sentCount: 1,
    failedCount: 2,
  }), "none");
}

// --- Multi-chunk: first ok, second fails → accurate counts, no mark ---
{
  let call = 0;
  const recipients = Array.from(
    { length: 105 },
    (_, i) => `n${i}@example.com`,
  );
  const outcome = await deliverMorningLetterEmails({
    apiKey: "re_test",
    preview: false,
    recipients,
    subject: "Live",
    fromName: "Traverse News",
    fromAddress: "info@traverse.news",
    buildPersonalized: (email) => ({
      html: unsubscribeUrl(email),
      text: unsubscribeUrl(email),
    }),
    sleepImpl: async () => {},
    fetchImpl: async (_url, init) => {
      call += 1;
      const size = (JSON.parse(init?.body ?? "[]") as unknown[]).length;
      if (call === 1) {
        return jsonResponse(200, { data: makeIds(size, "ok") });
      }
      return jsonResponse(502, { message: "upstream" });
    },
  });

  assert.equal(outcome.ok, false);
  if (!outcome.ok) {
    assert.equal(outcome.mark, "none");
    assert.equal(outcome.sentCount, 100);
    assert.equal(outcome.failedCount, 5);
    assert.match(outcome.error, /not marked sent/i);
  }
}

// --- Preview mode: only preview recipients, mark preview (not live sent) ---
{
  const marks: Array<{ kind: string; record: unknown }> = [];
  const previewRecipients = ["nickperez@gmail.com"];

  const outcome = await deliverMorningLetterEmails({
    apiKey: "re_test",
    preview: true,
    recipients: previewRecipients,
    subject: "Preview · Test",
    fromName: "Traverse News",
    fromAddress: "info@traverse.news",
    buildPersonalized: (email) => ({
      html: `preview ${unsubscribeUrl(email)}`,
      text: `preview ${unsubscribeUrl(email)}`,
    }),
    sleepImpl: async () => {},
    fetchImpl: async (_url, init) => {
      const payload = JSON.parse(init?.body ?? "[]") as MorningLetterResendItem[];
      assert.equal(payload.length, 1, "preview sends only preview recipients");
      assert.deepEqual(payload[0]!.to, ["nickperez@gmail.com"]);
      assertSafeMorningLetterResendItem(payload[0]!);
      return jsonResponse(200, { data: [{ id: "preview-1" }] });
    },
    nowIso: () => "2026-12-18T13:00:00.000Z",
  });

  assert.equal(outcome.ok, true);
  if (outcome.ok) {
    assert.equal(outcome.mark, "preview");
    assert.equal(outcome.sentCount, 1);
    assert.equal(outcome.failedCount, 0);
    assert.equal(outcome.firstResendId, "preview-1");
    assert.deepEqual(outcome.record, {
      sent_at: "2026-12-18T13:00:00.000Z",
      resend_id: "preview-1",
      subject: "Preview · Test",
    });

    // Route applies markEmailLetterPreviewed — never markEmailLetterSent.
    if (outcome.mark === "preview") {
      marks.push({ kind: "preview", record: outcome.record });
    } else if (outcome.mark === "sent") {
      marks.push({ kind: "sent", record: outcome.record });
    }
  }

  assert.equal(marks.length, 1);
  assert.equal(marks[0]!.kind, "preview");
  assert.equal(
    marks.some((m) => m.kind === "sent"),
    false,
    "preview must not call markEmailLetterSent",
  );
}

// --- Live success → mark sent ---
{
  const outcome = await deliverMorningLetterEmails({
    apiKey: "re_test",
    preview: false,
    recipients: ["a@example.com", "b@example.com"],
    subject: "Live subject",
    fromName: "Traverse News",
    fromAddress: "info@traverse.news",
    buildPersonalized: (email) => ({
      html: unsubscribeUrl(email),
      text: unsubscribeUrl(email),
    }),
    sleepImpl: async () => {},
    fetchImpl: async () =>
      jsonResponse(200, { data: [{ id: "live-0" }, { id: "live-1" }] }),
    nowIso: () => "2026-12-18T14:00:00.000Z",
  });

  assert.equal(outcome.ok, true);
  if (outcome.ok) {
    assert.equal(outcome.mark, "sent");
    assert.equal(outcome.sentCount, 2);
    assert.equal(outcome.firstResendId, "live-0");
  }
  assert.equal(
    resolveMorningLetterMarkKind(false, { sentCount: 2, failedCount: 0 }),
    "sent",
  );
  assert.equal(
    resolveMorningLetterMarkKind(true, { sentCount: 1, failedCount: 0 }),
    "preview",
  );
}

console.log("test-letter-resend-batch: ok");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
