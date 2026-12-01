// node --test tests/  (Node strips the types). Affiliate /go/ URL builders (src/lib/affiliate.ts).
import test from "node:test";
import assert from "node:assert/strict";
import {
  GO_BASE_URL,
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

test("goUrl builds first-party /go/:merchant URLs with q, artist, and src", () => {
  const url = goUrl("amazon", { q: "BTS album", artist: "BTS", src: "home_hero" });
  assert.ok(url.startsWith(`${GO_BASE_URL}/amazon?`));
  const parsed = new URL(url);
  assert.equal(parsed.pathname, "/go/amazon");
  assert.equal(parsed.searchParams.get("q"), "BTS album");
  assert.equal(parsed.searchParams.get("artist"), "BTS");
  assert.equal(parsed.searchParams.get("src"), "home_hero");
});

test("goUrl omits blank parameters cleanly", () => {
  const url = goUrl("ktown4u", { q: "   ", src: "me_merch" }, "https://example.com/go/");
  assert.equal(url, "https://example.com/go/ktown4u?src=me_merch");
});

test("buildTicketSearchUrl routes Vivid Seats, StubHub, SeatGeek, and Ticketmaster through /go/", () => {
  const vs = buildTicketSearchUrl("Vivid Seats", "BLACKPINK", "concerts_resale");
  assert.ok(vs && vs.includes("/go/vividseats?"));
  assert.equal(new URL(vs).searchParams.get("q"), "BLACKPINK");
  assert.equal(new URL(vs).searchParams.get("src"), "concerts_resale");

  const sh = buildTicketSearchUrl("stubhub", "Stray Kids");
  assert.ok(sh && sh.includes("/go/stubhub?"));
  assert.equal(new URL(sh).searchParams.get("artist"), "Stray Kids");

  const sg = buildTicketSearchUrl("SeatGeek", "TWICE", "concerts_kit");
  assert.ok(sg && sg.includes("/go/seatgeek?"));

  assert.equal(buildTicketSearchUrl("unknown-broker", "BTS"), null);
});

test("concertSearchUrl routes Ticketmaster searches through /go/ticketmaster", () => {
  const url = concertSearchUrl("SEVENTEEN");
  const parsed = new URL(url);
  assert.equal(parsed.pathname, "/go/ticketmaster");
  assert.equal(parsed.searchParams.get("q"), "SEVENTEEN");
  assert.equal(parsed.searchParams.get("src"), "concerts_grid");
});

test("albumSearchTerm strips parentheticals and falls back to artist on TBA titles", () => {
  assert.equal(albumSearchTerm("IVE", "Looks Can Kill (pre-release)"), "IVE Looks Can Kill");
  assert.equal(albumSearchTerm("BTS", "Prologue Single (title TBA)"), "BTS");
  assert.equal(albumSearchTerm("aespa", "SYNCHRONIZE"), "aespa SYNCHRONIZE");
});

test("albumStoreLinks returns Ktown4u, YesAsia, and Amazon /go/ pills", () => {
  const links = albumStoreLinks("Stray Kids", "SKZ-REPLAY", "home_preorder");
  assert.equal(links.length, 3);
  assert.deepEqual(links.map(l => l.merchant), ["ktown4u", "yesasia", "amazon"]);
  for (const link of links) {
    assert.ok(isHttpUrl(link.href));
    const parsed = new URL(link.href);
    assert.equal(parsed.pathname, `/go/${link.merchant}`);
    assert.equal(parsed.searchParams.get("artist"), "Stray Kids");
    assert.equal(parsed.searchParams.get("src"), "home_preorder");
  }
});

test("preorderUrl, albumSearchUrl, merchShopUrl, and directMerchantUrl produce valid HTTPS URLs", () => {
  assert.equal(new URL(preorderUrl("IVE", "STARLIGHT")).pathname, "/go/ktown4u");
  assert.equal(new URL(albumSearchUrl("IVE", "STARLIGHT")).pathname, "/go/yesasia");
  assert.equal(new URL(merchShopUrl("cokodive", "me_merch")).pathname, "/go/cokodive");

  assert.equal(directMerchantUrl("stubhub", "BTS"), "https://www.stubhub.com/find/s/?q=BTS");
  assert.equal(directMerchantUrl("amazon", "clear stadium bag"), "https://www.amazon.com/s?k=clear%20stadium%20bag");
  assert.equal(isHttpUrl("https://swaiyu-go.mihir86-mp.workers.dev/go/amazon"), true);
  assert.equal(isHttpUrl("javascript:alert(1)"), false);
  assert.equal(isHttpUrl(null), false);
});
