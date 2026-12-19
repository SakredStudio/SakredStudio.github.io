// fandrop-ai — FANI proxy for https://sakredstudio.github.io
// Browser → POST / {kind, max_tokens, messages} → Anthropic Messages API.
// Guards, in order: origin allowlist → per-IP rate limit (RATE_LIMITER) → body size and shape →
// DAILY GLOBAL CAP (D1 `counters`, fails closed) → fixed model, server-side prompt, max_tokens cap → upstream.
//
// Hardened on 2026-12-19 (review of 2026-12-18, finding A1). The Origin header is only a line of text that any
// script can type, so this Worker must be safe to call for anyone:
//   1. The model is always Haiku. A "model" in the body is ignored.
//   2. The body is read as text and refused above MAX_BODY_BYTES; only the newest MAX_MESSAGES messages are
//      used (apps installed before this change send the whole chat, so a long one is trimmed, not refused); each is
//      {role: "user" | "assistant", content: "<plain text>"}. Content blocks (images, documents) are refused.
//   3. The instructions are picked here (src/prompts.js), by "kind": "fani" or "chant". A "system" in the body is
//      never passed on. Apps installed before this change still send "model" and "system": both are ignored
//      without an error, and their chant requests are recognised by how their old "system" text begins.
//   4. The daily cap fails CLOSED: no database, or a database error, answers 429 daily_cap.
//   5. An error from Anthropic is answered with a short fixed message, never its raw text or status.
import { faniSystem, CHANT_SYSTEM, OLD_CHANT_START } from "./prompts.js";

export const MODEL = "claude-haiku-4-5-20251001";
export const MAX_TOKENS_CAP = 1024;
export const MAX_BODY_BYTES = 16_000;
export const MAX_MESSAGES = 20;
const ALLOWED_ORIGINS = new Set([
  "https://sakredstudio.github.io",
  "http://localhost:5173",
  "http://localhost:3000",
  "http://127.0.0.1:5173",
]);
const DEFAULT_DAILY_CAP = 2000;

const utcDay = () => new Date().toISOString().slice(0, 10);

// Reserve one slot for today. true → serve; false → cap reached OR the counter cannot be read. One D1 batch
// (insert-if-missing + conditional increment) so two requests racing at the limit cannot both pass.
// A missing or failing database means "no": an uncounted call is an unpaid-for call on the owner's bill, and the
// counter shares its database with the beacon, which anyone can fill up from outside.
async function takeDailySlot(env) {
  if (!env.DB) return false;
  const cap = Number.parseInt(env.DAILY_CAP, 10) || DEFAULT_DAILY_CAP;
  const day = utcDay();
  try {
    const [, upd] = await env.DB.batch([
      env.DB.prepare("INSERT INTO counters (day, n) VALUES (?1, 0) ON CONFLICT(day) DO NOTHING").bind(day),
      env.DB.prepare("UPDATE counters SET n = n + 1 WHERE day = ?1 AND n < ?2 RETURNING n").bind(day, cap),
    ]);
    return (upd.results || []).length > 0;
  } catch (err) {
    console.error("daily cap check failed", err);
    return false;
  }
}

/** The messages as plain {role, content} text pairs, or null when the list is not acceptable. */
function cleanMessages(list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const out = [];
  for (const m of list.slice(-MAX_MESSAGES)) {
    if (!m || typeof m !== "object") return null;
    if (m.role !== "user" && m.role !== "assistant") return null;
    if (typeof m.content !== "string" || m.content.length === 0) return null;
    out.push({ role: m.role, content: m.content });
  }
  // Anthropic wants the first message to be the user's; trimming can leave an answer in front.
  while (out.length && out[0].role !== "user") out.shift();
  return out.length ? out : null;
}

/** Which of the two server-side prompts this request gets. Nothing the caller sends is used as instructions. */
function systemFor(body) {
  const oldChant = typeof body.system === "string" && body.system.startsWith(OLD_CHANT_START);
  return body.kind === "chant" || (body.kind === undefined && oldChant) ? CHANT_SYSTEM : faniSystem();
}

/** The whole request handler. `fetchImpl` is the upstream call (tests pass a fake). */
export async function handle(request, env, { fetchImpl = fetch } = {}) {
  const origin = request.headers.get("Origin") || "";
  const originAllowed = ALLOWED_ORIGINS.has(origin);

  if (request.method === "OPTIONS") {
    if (!originAllowed) return new Response(null, { status: 403 });
    return new Response(null, { status: 204, headers: cors(origin) });
  }
  if (!originAllowed) {
    return new Response(JSON.stringify({ error: "forbidden" }), {
      status: 403,
      headers: { "content-type": "application/json" },
    });
  }

  const headers = cors(origin);
  const json = (obj, status = 200) =>
    new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", ...headers } });

  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  // Per-IP rate limit (native binding). The IP is a key only, never stored.
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const { success } = await env.RATE_LIMITER.limit({ key: ip });
  if (!success) return json({ error: "rate_limited" }, 429);

  // Size first, on the declared length and then on the text itself, before anything is parsed.
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY_BYTES) return json({ error: "too_large" }, 413);
  let text;
  try {
    text = await request.text();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return json({ error: "too_large" }, 413);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "messages required" }, 400);
  const messages = cleanMessages(body.messages);
  if (!messages) return json({ error: "messages required" }, 400);

  // Daily global cap, taken only for a request that will actually reach upstream — the app
  // renders this exact body as "FANI is resting, back tomorrow 💜".
  if (!(await takeDailySlot(env))) return json({ error: "daily_cap" }, 429);

  const asked = Number.isInteger(body.max_tokens) && body.max_tokens > 0 ? body.max_tokens : MAX_TOKENS_CAP;
  const payload = { model: MODEL, max_tokens: Math.min(asked, MAX_TOKENS_CAP), system: systemFor(body), messages };

  let upstream;
  try {
    upstream = await fetchImpl("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(payload),
    });
  } catch {
    return json({ error: "upstream_error" }, 502);
  }
  if (!upstream.ok) {
    // Anthropic's own error text and status stay in the Worker's log, not in the answer.
    console.error("upstream error", upstream.status);
    return json({ error: "upstream_error" }, 502);
  }
  const data = await upstream.text();
  return new Response(data, { status: 200, headers: { "content-type": "application/json", ...headers } });
}

export default {
  fetch(request, env) {
    return handle(request, env);
  },
};

function cors(origin) {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    "vary": "Origin",
  };
}
