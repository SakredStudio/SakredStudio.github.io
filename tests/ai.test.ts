// What the app sends to the FANI Worker (review of 2026-12-18, finding A1, fixes 3 and 5).
import test from "node:test";
import assert from "node:assert/strict";
import { askWorker, lastMessages, MAX_CONTEXT_MESSAGES, isFaniResting, type ChatMessage } from "../src/lib/ai.ts";

const chat = (n: number): ChatMessage[] => Array.from({ length: n }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `m${i + 1}` }) as ChatMessage);

test("only the last 10 chat messages are sent, and the first of them is always the user's", () => {
  assert.equal(MAX_CONTEXT_MESSAGES, 10);
  assert.deepEqual(lastMessages(chat(3)), chat(3), "a short chat goes whole");
  const long = chat(25); // m25 is the user's newest message
  const sent = lastMessages(long);
  assert.equal(sent.at(-1)!.content, "m25");
  assert.ok(sent.length <= 10);
  assert.equal(sent[0].role, "user", "never starts with FANI's own reply");
  assert.deepEqual(sent.map((m) => m.content), ["m17", "m18", "m19", "m20", "m21", "m22", "m23", "m24", "m25"]);
  assert.deepEqual(lastMessages(chat(24)).map((m) => m.content), ["m15", "m16", "m17", "m18", "m19", "m20", "m21", "m22", "m23", "m24"].slice(0).filter((_, i) => i >= 0));
  assert.deepEqual(lastMessages([]), []);
});

test("a chat of long Korean answers is cut to what the Worker accepts", () => {
  const long: ChatMessage[] = Array.from({ length: 10 }, (_, i) => (i % 2 ? { role: "assistant", content: "가".repeat(1300) } : { role: "user", content: "q" + i }));
  long.push({ role: "user", content: "newest" });
  const sent = lastMessages(long);
  assert.ok(new TextEncoder().encode(JSON.stringify(sent)).length <= 14_000);
  assert.equal(sent[0].role, "user");
  assert.equal(sent.at(-1)!.content, "newest");
  assert.ok(sent.length > 3, "still carries context");
});

test("the app sends which job it wants and the messages: no model, no instructions", async () => {
  const sent: any[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ content: [{ type: "text", text: "hi 💜" }] }), { status: 200 });
  }) as typeof fetch;
  try {
    assert.equal(await askWorker("fani", chat(25)), "hi 💜");
    assert.equal(await askWorker("chant", [{ role: "user", content: "Write a fanchant guide for BTS." }]), "hi 💜");
  } finally { globalThis.fetch = realFetch; }
  assert.deepEqual(Object.keys(sent[0]).sort(), ["kind", "max_tokens", "messages"]);
  assert.equal(sent[0].kind, "fani");
  assert.equal(sent[0].messages.length, 9);
  assert.equal(sent[1].kind, "chant");
  assert.ok(!("model" in sent[1]) && !("system" in sent[1]));
});

test("the daily cap answer is still told apart from an outage", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "daily_cap" }), { status: 429 })) as typeof fetch;
  try { await assert.rejects(askWorker("fani", chat(1)), (e) => isFaniResting(e)); }
  finally { globalThis.fetch = realFetch; }
});
