// swaiyu-go — First-party geo-routed affiliate redirect Worker.
//
//   GET /go/:merchant?q=<query>&artist=<artist>&src=<placement>
//       → 302 redirect to geo-routed, affiliate-tagged merchant URL
//       → logs anonymous count in D1: affiliate_clicks(day, merchant, placement, country, count)
//   GET /go/health
//       → 200 { ok: true, merchants: [...] }
//   GET /go/summary?key=<SUMMARY_KEY>
//       → 200 last 30 days of affiliate_clicks totals (requires SUMMARY_KEY secret)
//
// Privacy: only UTC day, merchant, placement, and 2-letter country count are stored.
// No IP, no user agent, no cookies, no device/user ID.

import { MERCHANTS, amazonStore, resolveRedirect } from "./router.js";

const SUMMARY_DAYS = 30;

const utcDay = (d = new Date()) => d.toISOString().slice(0, 10);

const json = (body, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function logClick(env, { merchant, placement, country }) {
  if (!env || !env.DB) return;
  try {
    await env.DB.prepare(
      "INSERT INTO affiliate_clicks (day, merchant, placement, country, count) VALUES (?1, ?2, ?3, ?4, 1) " +
      "ON CONFLICT(day, merchant, placement, country) DO UPDATE SET count = count + 1"
    ).bind(utcDay(), merchant, placement, country).run();
  } catch {
    // Never let D1 logging failures block or break a user's redirect.
  }
}

async function handleSummary(request, env) {
  const key = new URL(request.url).searchParams.get("key") || "";
  if (!env?.SUMMARY_KEY || !safeEqual(key, env.SUMMARY_KEY)) {
    return new Response("forbidden", { status: 403 });
  }
  if (!env.DB) return json({ error: "db_unbound" }, 503);

  const until = utcDay();
  const since = utcDay(new Date(Date.now() - (SUMMARY_DAYS - 1) * 86400000));
  const { results } = await env.DB.prepare(
    "SELECT day, merchant, placement, country, count FROM affiliate_clicks " +
    "WHERE day >= ?1 AND day <= ?2 ORDER BY day DESC, merchant, placement, country"
  ).bind(since, until).all();

  const byMerchant = {};
  const byPlacement = {};
  for (const r of results) {
    byMerchant[r.merchant] = (byMerchant[r.merchant] || 0) + r.count;
    byPlacement[r.placement] = (byPlacement[r.placement] || 0) + r.count;
  }

  return json({ since, until, days: SUMMARY_DAYS, byMerchant, byPlacement, rows: results });
}

export default {
  async fetch(request, env = {}, ctx = null) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS" && path === "/go/health") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
        },
      });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    if (path === "/go/health") {
      return json(
        { ok: true, merchants: MERCHANTS, amazon: amazonStore(request.cf?.country || "", env) },
        200,
        { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" },
      );
    }

    if (path === "/go/summary") {
      try { return await handleSummary(request, env); }
      catch { return json({ error: "internal_error" }, 500); }
    }

    const match = /^\/go\/([a-z0-9-]+)$/i.exec(path);
    if (!match) {
      return json({ error: "not_found" }, 404);
    }

    if (env?.RATE_LIMITER) {
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      try {
        const { success } = await env.RATE_LIMITER.limit({ key: ip });
        if (!success) return new Response("rate limited", { status: 429 });
      } catch {
        // Limiter unavailable → allow redirect rather than drop click.
      }
    }

    const merchant = match[1];
    const resolved = resolveRedirect({
      merchant,
      q: url.searchParams.get("q") || "",
      artist: url.searchParams.get("artist") || "",
      src: url.searchParams.get("src") || "",
      country: request.cf?.country || "",
      env,
    });

    if (!resolved) {
      return json({ error: "unknown_merchant" }, 404);
    }

    if (request.method === "GET") {
      const write = logClick(env, resolved);
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(write);
      else await write;
    }

    return new Response(null, {
      status: 302,
      headers: {
        Location: resolved.destination,
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer-when-downgrade",
      },
    });
  },
};
