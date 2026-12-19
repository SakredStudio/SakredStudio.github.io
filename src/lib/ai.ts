// All AI calls go through the FANI Cloudflare Worker (worker/fandrop-ai). It is NOT a private service: its
// origin check is only a line of text any script can send. What protects the owner's bill is on the Worker:
// one fixed model, its own instructions, a size limit, a per-IP rate limit and a daily cap that fails closed.
// No key ever ships in the bundle, and the app sends no model and no instructions: only which of the two
// jobs it wants ("fani" chat or a "chant" guide) and the messages (review of 2026-12-18, finding A1).
const WORKER_URL = "https://fandrop-ai.mihir86-mp.workers.dev";

export interface ChatMessage { role: "user" | "assistant"; content: string; }
export type AiKind = "fani" | "chant";

/** How many of the newest chat messages are sent along as context. */
export const MAX_CONTEXT_MESSAGES = 10;
/** The Worker refuses a request over 16,000 bytes; the messages stay well under it (Korean text is 3 bytes a letter). */
export const MAX_CONTEXT_BYTES = 14_000;
const bytesOf = (m: ChatMessage[]) => new TextEncoder().encode(JSON.stringify(m)).length;
/** The newest messages, at most `max` and MAX_CONTEXT_BYTES, starting at a user message (the API needs the first one to be the user's). */
export function lastMessages(history: ChatMessage[], max: number = MAX_CONTEXT_MESSAGES): ChatMessage[] {
  let tail = history.slice(-max);
  while (tail.length > 1 && bytesOf(tail) > MAX_CONTEXT_BYTES) tail = tail.slice(1);
  const firstUser = tail.findIndex((m) => m.role === "user");
  return firstUser <= 0 ? tail : tail.slice(firstUser);
}

// Thrown when the Worker answers 429 {"error":"daily_cap"} — the 2,000-requests-per-UTC-day
// budget is spent (worker/fandrop-ai-daily-cap.patch.md). Screens show FANI_RESTING_MSG.
export class FaniRestingError extends Error {
  constructor() { super("daily_cap"); this.name = "FaniRestingError"; }
}
export const FANI_RESTING_MSG = "FANI is resting, back tomorrow 💜";
export const isFaniResting = (e: unknown): e is FaniRestingError => e instanceof FaniRestingError;

// Returns the first text block of the reply, or "" if the Worker answered with a
// shape we don't recognise. Network / parse failures throw; the daily cap throws
// FaniRestingError so callers can tell it apart from a plain outage.
export async function askWorker(kind: AiKind, messages: ChatMessage[], maxTokens = 1000): Promise<string> {
  const res = await fetch(WORKER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, max_tokens: maxTokens, messages: lastMessages(messages) }),
  });
  const data = await res.json();
  if (res.status === 429 && data?.error === "daily_cap") throw new FaniRestingError();
  return data?.content?.find((b: { type: string }) => b.type === "text")?.text ?? "";
}
