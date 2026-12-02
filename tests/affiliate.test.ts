// node --test tests/  (Node strips the types). Affiliate /go/ URL builders & direct fallback (src/lib/affiliate.ts).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  GO_BASE_URL,
  PLACEMENTS,
  getGoWorkerState,
  setGoWorkerState,
  probeGoWorker,
  goUrl,
  directMerchantUrl,
  buildTicketSearchUrl,
  concertSearchUrl,
  albumSearchTerm,
  preorderUrl,
  albumSearchUrl,
  albumStoreLinks,
  merchShopUrl,
  isHttpUrl,
} from "../src/lib/affiliate.ts";
import { MERCH_SHOPS } from "../src/data/merch.ts";
import { PLACEMENTS as WORKER_PLACEMENTS } from "../worker/go/src/router.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("without a configured or reachable /go worker, all commerce helpers link straight to the merchant", () => {
  assert.equal(GO_BASE_URL, "");
  assert.equal(getGoWorkerState().reachable, false);

  assert.equal(goUrl("amazon", { q: "BTS album", artist: "BTS", src: "home_hero" }), "https://www.amazon.com/s?k=BTS%20album");
  assert.equal(buildTicketSearchUrl("Vivid Seats", "BLACKPINK", "concerts_resale"), "https://www.vividseats.com/search?searchTerm=BLACKPINK");
  assert.equal(buildTicketSearchUrl("stubhub", "Stray Kids"), "https://www.stubhub.com/secure/Search?q=Stray%20Kids");
  assert.equal(buildTicketSearchUrl("SeatGeek", "TWICE", "concerts_kit"), "https://seatgeek.com/search?search=TWICE");
  assert.equal(buildTicketSearchUrl("unknown-broker", "BTS"), null);
  assert.equal(concertSearchUrl("SEVENTEEN"), "https://www.ticketmaster.com/search?q=SEVENTEEN");
  assert.equal(preorderUrl("IVE", "STARLIGHT"), "https://www.ktown4u.com/search?keyword=IVE%20STARLIGHT");
  assert.equal(albumSearchUrl("IVE", "STARLIGHT"), directMerchantUrl("yesasia", "IVE STARLIGHT album"));
  assert.equal(merchShopUrl("cokodive", "me_merch"), "https://www.cokodive.com/");

  const links = albumStoreLinks("Stray Kids", "SKZ-REPLAY", "home_preorder");
  assert.deepEqual(links.map(l => l.merchant), ["ktown4u", "yesasia", "amazon"]);
  assert.equal(links[0].href, "https://www.ktown4u.com/search?keyword=Stray%20Kids%20SKZ-REPLAY");
  assert.equal(links[2].href, "https://www.amazon.com/s?k=Stray%20Kids%20SKZ-REPLAY%20kpop%20album");
});

test("probeGoWorker falls back to direct merchant URLs on error, HTTP 500, or non-ok health", async () => {
  try {
    assert.equal(await probeGoWorker("", async () => ({ ok: true, json: async () => ({ ok: true }) })), false);
    assert.equal(await probeGoWorker("https://swaiyu-go.example/go", async () => { throw new Error("network down"); }), false);
    assert.equal(goUrl("amazon", { q: "IVE" }), "https://www.amazon.com/s?k=IVE");

    assert.equal(await probeGoWorker("https://swaiyu-go.example/go", async () => ({ ok: false, status: 503, json: async () => ({ ok: false }) })), false);
    assert.equal(goUrl("ktown4u", { q: "IVE" }), "https://www.ktown4u.com/search?keyword=IVE");

    assert.equal(await probeGoWorker("https://swaiyu-go.example/go", async () => ({ ok: true, json: async () => ({ ok: false }) })), false);
    assert.equal(getGoWorkerState().reachable, false);
  } finally {
    setGoWorkerState({ baseUrl: "", reachable: false });
  }
});

test("when /go worker is configured and healthy (or explicit baseUrl given), links route through /go/:merchant", async () => {
  try {
    const ok = await probeGoWorker("https://swaiyu-go.example/go", async (url) => {
      assert.equal(url, "https://swaiyu-go.example/go/health");
      return { ok: true, json: async () => ({ ok: true }) };
    });
    assert.equal(ok, true);
    assert.equal(getGoWorkerState().reachable, true);

    const amz = new URL(goUrl("amazon", { q: "BTS album", artist: "BTS", src: "home_hero" }));
    assert.equal(amz.pathname, "/go/amazon");
    assert.equal(amz.searchParams.get("q"), "BTS album");
    assert.equal(amz.searchParams.get("artist"), "BTS");
    assert.equal(amz.searchParams.get("src"), "home_hero");

    const vs = new URL(buildTicketSearchUrl("Vivid Seats", "BLACKPINK", "concerts_resale")!);
    assert.equal(vs.pathname, "/go/vividseats");
    assert.equal(vs.searchParams.get("src"), "concerts_resale");

    const tm = new URL(concertSearchUrl("SEVENTEEN"));
    assert.equal(tm.pathname, "/go/ticketmaster");
    assert.equal(tm.searchParams.get("src"), "concerts_grid");

    const links = albumStoreLinks("Stray Kids", "SKZ-REPLAY", "home_preorder");
    for (const link of links) {
      assert.ok(isHttpUrl(link.href));
      const parsed = new URL(link.href);
      assert.equal(parsed.pathname, `/go/${link.merchant}`);
      assert.equal(parsed.searchParams.get("artist"), "Stray Kids");
      assert.equal(parsed.searchParams.get("src"), "home_preorder");
    }

    assert.equal(goUrl("ktown4u", { q: "   ", src: "me_merch" }, "https://example.com/go/"), "https://example.com/go/ktown4u?src=me_merch");
  } finally {
    setGoWorkerState({ baseUrl: "", reachable: false });
  }
});

test("albumSearchTerm strips parentheticals and falls back to artist on TBA titles", () => {
  assert.equal(albumSearchTerm("IVE", "Looks Can Kill (pre-release)"), "IVE Looks Can Kill");
  assert.equal(albumSearchTerm("BTS", "Prologue Single (title TBA)"), "BTS");
  assert.equal(albumSearchTerm("aespa", "SYNCHRONIZE"), "aespa SYNCHRONIZE");
});

test("directMerchantUrl and isHttpUrl behave safely", () => {
  assert.equal(directMerchantUrl("stubhub", "BTS"), "https://www.stubhub.com/secure/Search?q=BTS");
  assert.equal(directMerchantUrl("amazon", "clear stadium bag"), "https://www.amazon.com/s?k=clear%20stadium%20bag");
  assert.equal(isHttpUrl("https://www.amazon.com/s?k=kpop"), true);
  assert.equal(isHttpUrl("javascript:alert(1)"), false);
  assert.equal(isHttpUrl(null), false);
});

test("Amazon card omits unverified price/shipping claims, Disclosure/Privacy make no unconfirmed network claims, and placements match worker", () => {
  const amazon = MERCH_SHOPS.find(s => s.merchant === "amazon");
  assert.ok(amazon);
  assert.equal(amazon.price, undefined);
  assert.ok(!/\$12|75|shipping|delivery/i.test(`${amazon.tag} ${amazon.desc}`));

  const ui = fs.readFileSync(path.join(ROOT, "src/components/ui.tsx"), "utf8");
  const privacy = fs.readFileSync(path.join(ROOT, "public/privacy.html"), "utf8");
  for (const text of [ui, privacy]) {
    assert.ok(!/Amazon Associates?|Impact|Partnerize/i.test(text), "unconfirmed affiliate network claim found");
  }
  assert.deepEqual([...PLACEMENTS], [...WORKER_PLACEMENTS]);
});
