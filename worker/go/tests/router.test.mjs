import test from "node:test";
import assert from "node:assert/strict";
import { MERCHANTS, PLACEMENTS, resolveRedirect, wrapPartnerize, sanitizeQuery, sanitizePlacement, normalizeCountry } from "../src/router.js";
import worker from "../src/index.js";

test("MERCHANTS allowlist contains all 9 expected merchants", () => {
  assert.deepEqual([...MERCHANTS], [
    "amazon",
    "yesasia",
    "ktown4u",
    "yesstyle",
    "vividseats",
    "stubhub",
    "seatgeek",
    "ticketmaster",
    "cokodive",
  ]);
});

test("amazon geo-routes across all supported storefronts and injects per-country tag", () => {
  const env = {
    AMZ_TAG_US: "swaiyu-20",
    AMZ_TAG_CA: "swaiyuca-20",
    AMZ_TAG_UK: "swaiyuuk-21",
    AMZ_TAG_DE: "swaiyude-21",
    AMZ_TAG_JP: "swaiyujp-22",
    AMZ_TAG_IN: "swaiyuin-21",
    AMZ_TAG_BR: "swaiyubr-20",
  };
  const cases = [
    ["US", "https://www.amazon.com/s?k=BTS+album&tag=swaiyu-20"],
    ["CA", "https://www.amazon.ca/s?k=BTS+album&tag=swaiyuca-20"],
    ["GB", "https://www.amazon.co.uk/s?k=BTS+album&tag=swaiyuuk-21"],
    ["UK", "https://www.amazon.co.uk/s?k=BTS+album&tag=swaiyuuk-21"],
    ["DE", "https://www.amazon.de/s?k=BTS+album&tag=swaiyude-21"],
    ["JP", "https://www.amazon.co.jp/s?k=BTS+album&tag=swaiyujp-22"],
    ["IN", "https://www.amazon.in/s?k=BTS+album&tag=swaiyuin-21"],
    ["BR", "https://www.amazon.com.br/s?k=BTS+album&tag=swaiyubr-20"],
    ["ID", "https://www.amazon.com/s?k=BTS+album&tag=swaiyu-20"], // default fallback to US
    ["",   "https://www.amazon.com/s?k=BTS+album&tag=swaiyu-20"],
  ];

  for (const [country, expected] of cases) {
    const res = resolveRedirect({ merchant: "amazon", q: "BTS album", country, env });
    assert.ok(res);
    assert.equal(res.destination, expected.replace(/\+/g, "%20"));
  }
});

test("amazon without tag omits tag parameter cleanly", () => {
  const res = resolveRedirect({ merchant: "amazon", q: "clear stadium bag", country: "US", env: {} });
  assert.equal(res.destination, "https://www.amazon.com/s?k=clear%20stadium%20bag");
});

test("yesasia injects YESASIA_AID or falls back to SOVRN_KEY", () => {
  const direct = resolveRedirect({
    merchant: "yesasia",
    q: "IVE album",
    env: { YESASIA_AID: "123456", SOVRN_KEY: "sovrn-key" },
  });
  assert.ok(direct.destination.startsWith("https://www.yesasia.com/global/search/"));
  assert.ok(direct.destination.includes("aid=123456"));
  assert.ok(!direct.destination.includes("viglink.com"));

  const fallback = resolveRedirect({
    merchant: "yesasia",
    q: "IVE album",
    env: { SOVRN_KEY: "sovrn-key" },
  });
  assert.ok(fallback.destination.startsWith("https://redirect.viglink.com?key=sovrn-key&u="));
});

test("ktown4u & cokodive support direct REF or Sovrn fallback", () => {
  const kt = resolveRedirect({ merchant: "ktown4u", q: "Stray Kids", env: { KTOWN4U_REF: "swaiyu" } });
  assert.equal(kt.destination, "https://www.ktown4u.com/search?keyword=Stray%20Kids&ref=swaiyu");

  const ktSovrn = resolveRedirect({ merchant: "ktown4u", q: "Stray Kids", env: { SOVRN_KEY: "abc" } });
  assert.equal(
    ktSovrn.destination,
    `https://redirect.viglink.com?key=abc&u=${encodeURIComponent("https://www.ktown4u.com/search?keyword=Stray%20Kids")}`
  );

  const coko = resolveRedirect({ merchant: "cokodive", q: "lightstick", env: { COKODIVE_REF: "swaiyu" } });
  assert.equal(coko.destination, "https://www.cokodive.com/search?q=lightstick&ref=swaiyu");
});

test("yesstyle supports rewards code and optional Impact prefix", () => {
  const rcoOnly = resolveRedirect({
    merchant: "yesstyle",
    q: "kpop outfit",
    env: { YESSTYLE_REWARDS_CODE: "SWAIYU" },
  });
  assert.equal(rcoOnly.destination, "https://www.yesstyle.com/en/list.html?q=kpop%20outfit&rco=SWAIYU");

  const withImpact = resolveRedirect({
    merchant: "yesstyle",
    q: "kpop outfit",
    env: {
      YESSTYLE_REWARDS_CODE: "SWAIYU",
      YESSTYLE_IMPACT_PREFIX: "https://yesstyle.sjv.io/c/999/111/222?u=",
    },
  });
  assert.equal(
    withImpact.destination,
    `https://yesstyle.sjv.io/c/999/111/222?u=${encodeURIComponent("https://www.yesstyle.com/en/list.html?q=kpop%20outfit&rco=SWAIYU")}`
  );
});

test("ticket merchants (vividseats, stubhub, seatgeek, ticketmaster) route & wrap prefixes cleanly", () => {
  const vs = resolveRedirect({
    merchant: "vividseats",
    artist: "BLACKPINK",
    env: { IMPACT_VIVIDSEATS_PREFIX: "https://vividseats.pxf.io/c/123/456/789?u={u}" },
  });
  assert.equal(
    vs.destination,
    `https://vividseats.pxf.io/c/123/456/789?u=${encodeURIComponent("https://www.vividseats.com/search?searchTerm=BLACKPINK")}`
  );

  const shCA = resolveRedirect({
    merchant: "stubhub",
    q: "BTS",
    country: "CA",
    env: { PARTNERIZE_STUBHUB_PREFIX: "https://stubhub.prf.hn/click/camref:abc/destination:" },
  });
  assert.equal(
    shCA.destination,
    `https://stubhub.prf.hn/click/camref:abc/destination:${encodeURIComponent("https://www.stubhub.ca/secure/Search?q=BTS")}`
  );

  // Bare Partnerize camref and base URL inject /pubref:<placement>/destination:<encoded>
  const shCamref = resolveRedirect({
    merchant: "stubhub",
    q: "BTS",
    src: "concerts_resale",
    country: "US",
    env: { PARTNERIZE_STUBHUB_PREFIX: "1011lA4bc" },
  });
  assert.equal(
    shCamref.destination,
    `https://prf.hn/click/camref:1011lA4bc/pubref:concerts_resale/destination:${encodeURIComponent("https://www.stubhub.com/secure/Search?q=BTS")}`
  );

  const shBase = wrapPartnerize("https://www.stubhub.com/secure/Search?q=IVE", "PARTNERIZE_STUBHUB_PREFIX", {
    PARTNERIZE_STUBHUB_PREFIX: "https://prf.hn/click/camref:1011lA4bc",
  }, "concerts_grid");
  assert.equal(
    shBase,
    `https://prf.hn/click/camref:1011lA4bc/pubref:concerts_grid/destination:${encodeURIComponent("https://www.stubhub.com/secure/Search?q=IVE")}`
  );

  const shUK = resolveRedirect({ merchant: "stubhub", q: "TWICE", country: "GB", env: {} });
  assert.equal(shUK.destination, "https://www.stubhub.co.uk/secure/Search?q=TWICE");

  const sg = resolveRedirect({ merchant: "seatgeek", q: "aespa", env: {} });
  assert.equal(sg.destination, "https://seatgeek.com/search?search=aespa");

  const tmCA = resolveRedirect({ merchant: "ticketmaster", q: "SEVENTEEN", country: "CA", env: {} });
  assert.equal(tmCA.destination, "https://www.ticketmaster.ca/search?q=SEVENTEEN");
});

test("open-redirect protection: rejects unknown merchants and ignores raw URL params", () => {
  assert.equal(resolveRedirect({ merchant: "evil", q: "https://evil.com" }), null);
  assert.equal(resolveRedirect({ merchant: "https://evil.com" }), null);
  assert.equal(resolveRedirect({ merchant: "../amazon" }), null);
  assert.equal(resolveRedirect({ merchant: "" }), null);
  assert.equal(resolveRedirect({ merchant: null }), null);

  // Even if caller passes a URL in q, destination host is still strictly amazon.com
  const res = resolveRedirect({ merchant: "amazon", q: "https://evil.com/phish", country: "US", env: {} });
  assert.equal(new URL(res.destination).hostname, "www.amazon.com");
});

test("sanitizers trim control characters, cap lengths, allowlist placement, and normalize country", () => {
  assert.equal(sanitizeQuery("  BTS\r\n\tLive  "), "BTS Live");
  assert.equal(sanitizeQuery("a".repeat(300)).length, 160);
  for (const p of PLACEMENTS) {
    assert.equal(sanitizePlacement(`  ${p.toUpperCase()}  `), p);
  }
  assert.equal(sanitizePlacement("Home Hero!@#"), "unknown");
  assert.equal(sanitizePlacement("injected_campaign"), "unknown");
  assert.equal(sanitizePlacement(""), "unknown");
  assert.equal(sanitizePlacement(null), "unknown");
  assert.equal(normalizeCountry("ca"), "CA");
  assert.equal(normalizeCountry("invalid"), "XX");
});

test("worker fetch: /go/health returns ok + merchants with CORS and handles OPTIONS", async () => {
  const res = await worker.fetch(new Request("https://swaiyu-go.example.workers.dev/go/health"), {});
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.merchants.length, 9);

  const preflight = await worker.fetch(new Request("https://swaiyu-go.example.workers.dev/go/health", { method: "OPTIONS" }), {});
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), "*");
});

test("worker fetch: /go/:merchant returns 302 with headers and logs anonymous D1 click", async () => {
  const boundArgs = [];
  const mockEnv = {
    AMZ_TAG_CA: "swaiyuca-20",
    DB: {
      prepare() {
        return {
          bind(...args) {
            boundArgs.push(args);
            return { async run() { return { success: true }; } };
          },
        };
      },
    },
  };

  const req = new Request("https://swaiyu-go.example.workers.dev/go/amazon?q=IVE+album&src=home_hero");
  Object.defineProperty(req, "cf", { value: { country: "CA" } });

  const waits = [];
  const ctx = { waitUntil(p) { waits.push(p); } };

  const res = await worker.fetch(req, mockEnv, ctx);
  await Promise.all(waits);

  assert.equal(res.status, 302);
  assert.equal(res.headers.get("Location"), "https://www.amazon.ca/s?k=IVE%20album&tag=swaiyuca-20");
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  assert.equal(res.headers.get("Referrer-Policy"), "no-referrer-when-downgrade");

  assert.equal(boundArgs.length, 1);
  const [day, merchant, placement, country] = boundArgs[0];
  assert.match(day, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(merchant, "amazon");
  assert.equal(placement, "home_hero");
  assert.equal(country, "CA");
});

test("worker fetch: unknown merchant returns 404, non-GET returns 405, D1 errors do not break redirect", async () => {
  const badMerchant = await worker.fetch(new Request("https://swaiyu-go.example.workers.dev/go/phish"), {});
  assert.equal(badMerchant.status, 404);

  const badMethod = await worker.fetch(new Request("https://swaiyu-go.example.workers.dev/go/amazon", { method: "POST" }), {});
  assert.equal(badMethod.status, 405);

  const failingDbEnv = {
    DB: {
      prepare() {
        return { bind() { return { async run() { throw new Error("d1 down"); } }; } };
      },
    },
  };
  const res = await worker.fetch(new Request("https://swaiyu-go.example.workers.dev/go/ktown4u?q=BTS"), failingDbEnv);
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("Location"), "https://www.ktown4u.com/search?keyword=BTS");
});

test("amazonStore gives the app the visitor's store and tag for a direct link", async () => {
  const { amazonStore } = await import("../src/router.js");
  assert.deepEqual(amazonStore("CA", { AMZ_TAG_CA: "swaiyu-20" }), { domain: "www.amazon.ca", tag: "swaiyu-20" });
  assert.deepEqual(amazonStore("FR", { AMZ_TAG_US: "swaiyuus-20" }), { domain: "www.amazon.com", tag: "swaiyuus-20" });
  assert.deepEqual(amazonStore("CA", {}), { domain: "www.amazon.ca", tag: "" });
  assert.deepEqual(amazonStore("CA", { AMZ_TAG_CA: "bad tag&x=1" }), { domain: "www.amazon.ca", tag: "" });
});
