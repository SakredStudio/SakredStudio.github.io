// The service worker's saved offline start page (review of 2026-12-18, finding B3).
// public/sw.js is run here against a fake cache and a fake network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/sw.js"), "utf8");
const ORIGIN = "https://sakredstudio.github.io";

function startWorker(pages: Record<string, { status: number; body: string }>) {
  const store = new Map<string, string>(); // cache key -> body
  let online = true;
  const listeners: Record<string, (e: any) => void> = {};
  const cache = {
    addAll: async (list: string[]) => { for (const p of list) if (pages[p]) store.set(p, pages[p].body); },
    match: async (k: string) => (store.has(k) ? new Response(store.get(k)!) : undefined),
    put: async (key: any, res: Response) => { store.set(typeof key === "string" ? key : new URL(key.url).pathname, await res.text()); },
  };
  const caches = {
    open: async () => cache,
    keys: async () => [],
    delete: async () => true,
    match: async (key: any) => { const k = typeof key === "string" ? key : new URL(key.url).pathname; return store.has(k) ? new Response(store.get(k)!) : undefined; },
  };
  const fetchFake = async (req: any) => {
    if (!online) throw new TypeError("offline");
    const p = pages[new URL(req.url).pathname] ?? { status: 404, body: "GitHub 404 page" };
    return new Response(p.body, { status: p.status });
  };
  const self = { location: { origin: ORIGIN }, addEventListener: (t: string, fn: (e: any) => void) => { listeners[t] = fn; }, skipWaiting() {}, clients: { claim() {} } };
  new Function("self", "caches", "fetch", "Response", src)(self, caches, fetchFake, Response);
  /** Open a page the way a browser does (a navigation) and give back what the user sees. */
  const open = async (path: string) => {
    let answer: Promise<Response> | undefined;
    listeners.fetch({ request: { method: "GET", mode: "navigate", url: ORIGIN + path }, respondWith: (p: Promise<Response>) => { answer = p; } });
    const res = await answer!;
    await new Promise((r) => setTimeout(r, 5)); // let the save into the cache finish
    return res ? await res.text() : "(nothing)";
  };
  const install = async () => { let p: Promise<unknown> | undefined; listeners.install({ waitUntil: (x: Promise<unknown>) => { p = x; } }); await p; };
  return { open, install, has: (k: string) => store.has(k), setOnline: (v: boolean) => { online = v; }, saved: () => store.get("/") };
}
const PAGES = { "/": { status: 200, body: "THE APP" }, "/index.html": { status: 200, body: "THE APP" }, "/privacy.html": { status: 200, body: "PRIVACY PAGE" } };

test("B3: opening the privacy page no longer replaces the saved start page", async () => {
  const sw = startWorker(PAGES);
  assert.equal(await sw.open("/"), "THE APP");
  assert.equal(sw.saved(), "THE APP");
  assert.equal(await sw.open("/privacy.html"), "PRIVACY PAGE", "online, the privacy page itself still opens");
  assert.equal(sw.saved(), "THE APP", "the saved copy is still the app");
  sw.setOnline(false);
  assert.equal(await sw.open("/"), "THE APP", "offline at the concert: the app, not the privacy page");
});

test("installing saves the app's own script and style files, so one open after an update is enough for offline", async () => {
  const html = '<script type="module" src="./assets/index-AbC123.js"></script><link rel="stylesheet" href="/assets/index-x_9.css">';
  const sw = startWorker({ "/": { status: 200, body: html }, "/assets/index-AbC123.js": { status: 200, body: "JS" }, "/assets/index-x_9.css": { status: 200, body: "CSS" } });
  await sw.install();
  assert.ok(sw.has("/assets/index-AbC123.js") && sw.has("/assets/index-x_9.css"));
});

test("B3: a wrong address or a failed load is never saved as the start page", async () => {
  const sw = startWorker({ ...PAGES, "/broken": { status: 500, body: "SERVER ERROR" } });
  await sw.open("/index.html");
  assert.equal(sw.saved(), "THE APP", "/index.html counts as the start page");
  assert.equal(await sw.open("/no-such-page"), "GitHub 404 page");
  await sw.open("/broken");
  assert.equal(sw.saved(), "THE APP");
  // the start page itself answering with an error is not saved either
  const bad = startWorker({ "/": { status: 503, body: "TRY LATER" } });
  await bad.open("/");
  assert.equal(bad.saved(), undefined);
});

test("B3: the cache name was raised so installed phones take the new service worker's cache", () => {
  const name = /const CACHE_NAME = '([^']+)'/.exec(src)![1];
  assert.match(name, /^swaiyu-v\d+$/);
  assert.ok(Number(name.slice("swaiyu-v".length)) >= 5, name);
});
