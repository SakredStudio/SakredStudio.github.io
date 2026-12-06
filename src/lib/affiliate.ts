// Outbound commerce links — routed through our first-party geo-routed Cloudflare Worker
// (`worker/go/` → `/go/:merchant`) so links are adblock-proof, zero-JS-race, and
// hot-swappable without rebuilding the app or TWA.
// The global vglnk.js script (index.html) remains only as a passive fallback.

export type MerchantId =
  | "amazon"
  | "yesasia"
  | "ktown4u"
  | "yesstyle"
  | "vividseats"
  | "stubhub"
  | "seatgeek"
  | "ticketmaster"
  | "cokodive";

export interface StoreLink {
  label: string;
  merchant: MerchantId;
  href: string;
}

export const PLACEMENTS = [
  "home_hero",
  "home_drop",
  "home_preorder",
  "home_released",
  "concerts_grid",
  "concerts_resale",
  "concerts_kit",
  "concerts_merch",
  "me_merch",
] as const;

export type PlacementId = (typeof PLACEMENTS)[number];

function resolveGoBase(): string {
  try {
    const env = (import.meta as { env?: Record<string, string | undefined> }).env;
    const custom = env?.VITE_GO_BASE_URL?.trim();
    if (custom && /^https?:\/\//i.test(custom)) return custom.replace(/\/+$/, "");
  } catch { /* non-Vite runtime (e.g. node --test) */ }
  return "";
}

export const GO_BASE_URL: string = resolveGoBase();

// Runtime /go worker availability: starts unreachable so static builds default to direct merchant
// links when no worker is configured or while offline/unreachable.
const workerState = {
  baseUrl: GO_BASE_URL,
  reachable: false,
};
const workerListeners = new Set<() => void>();

// Amazon is linked DIRECTLY, never through /go: its programme does not pay on a link that
// reaches Amazon through a redirect. The worker's /health only tells us which store and tag
// fit the visitor's country; with no answer the link is the plain amazon.com search.
const AMAZON_DOMAINS = new Set([
  "www.amazon.com", "www.amazon.ca", "www.amazon.co.uk", "www.amazon.de",
  "www.amazon.co.jp", "www.amazon.in", "www.amazon.com.br",
]);
const amazonState = { domain: "www.amazon.com", tag: "" };

export const getAmazonTag = (): string => amazonState.tag;

export function setAmazonStore(next: unknown): void {
  const o = (next && typeof next === "object" ? next : {}) as { domain?: unknown; tag?: unknown };
  amazonState.domain = typeof o.domain === "string" && AMAZON_DOMAINS.has(o.domain) ? o.domain : "www.amazon.com";
  amazonState.tag = typeof o.tag === "string" && /^[a-z0-9-]{1,40}$/i.test(o.tag) ? o.tag : "";
  for (const listener of workerListeners) listener();
}

export function amazonUrl(query = ""): string {
  const base = `https://${amazonState.domain}/s?k=${encodeURIComponent(query.trim() || "kpop")}`;
  return amazonState.tag ? `${base}&tag=${encodeURIComponent(amazonState.tag)}` : base;
}

export function getGoWorkerState(): { baseUrl: string; reachable: boolean } {
  return { ...workerState };
}

export function setGoWorkerState(next: { baseUrl?: string; reachable?: boolean }): void {
  if (next.baseUrl !== undefined) {
    const trimmed = next.baseUrl.trim();
    workerState.baseUrl = /^https?:\/\//i.test(trimmed) ? trimmed.replace(/\/+$/, "") : "";
  }
  if (next.reachable !== undefined) {
    workerState.reachable = Boolean(next.reachable) && Boolean(workerState.baseUrl);
  }
  for (const listener of workerListeners) listener();
}

export function subscribeGoWorker(listener: () => void): () => void {
  workerListeners.add(listener);
  return () => workerListeners.delete(listener);
}

/**
 * Probe `<baseUrl>/health` and enable `/go/:merchant` links only when it responds `{ ok: true }`.
 * Never throws; leaves `reachable: false` on network failure, timeout, or non-ok response.
 */
export async function probeGoWorker(
  baseUrl: string = workerState.baseUrl,
  fetchImpl: typeof fetch | undefined = globalThis.fetch,
  timeoutMs = 2500,
): Promise<boolean> {
  const clean = /^https?:\/\//i.test(baseUrl.trim()) ? baseUrl.trim().replace(/\/+$/, "") : "";
  if (!clean || typeof fetchImpl !== "function") {
    setGoWorkerState({ baseUrl: clean, reachable: false });
    return false;
  }
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = setTimeout(() => ctrl?.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${clean}/health`, {
      method: "GET",
      cache: "no-store",
      ...(ctrl ? { signal: ctrl.signal } : {}),
    });
    if (!res || !res.ok) {
      setGoWorkerState({ baseUrl: clean, reachable: false });
      return false;
    }
    const body = (await res.json()) as { ok?: unknown; amazon?: unknown };
    const ok = Boolean(body && body.ok === true);
    if (ok) setAmazonStore(body.amazon);
    setGoWorkerState({ baseUrl: clean, reachable: ok });
    return ok;
  } catch {
    setGoWorkerState({ baseUrl: clean, reachable: false });
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Build a first-party `/go/:merchant` redirect URL when the `/go` worker is configured and reachable;
 * otherwise fall back directly to `directMerchantUrl` so the site works with no worker deployed.
 */
export function goUrl(
  merchant: MerchantId,
  opts: { q?: string; artist?: string; src?: string } = {},
  baseUrl?: string,
): string {
  const q = opts.q?.trim();
  const artist = opts.artist?.trim();
  const src = opts.src?.trim();
  if (merchant === "amazon") return amazonUrl(q || artist || "");
  const explicit = baseUrl !== undefined ? baseUrl.trim() : undefined;
  const effectiveBase = explicit !== undefined
    ? (/^https?:\/\//i.test(explicit) ? explicit.replace(/\/+$/, "") : "")
    : (workerState.reachable ? workerState.baseUrl : "");
  if (!effectiveBase) {
    return directMerchantUrl(merchant, q || artist || "");
  }
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (artist) params.set("artist", artist);
  if (src) params.set("src", src);
  const qs = params.toString();
  return `${effectiveBase}/${merchant}${qs ? `?${qs}` : ""}`;
}

/**
 * Direct merchant URL fallback (used for reference / offline inspection).
 */
export function directMerchantUrl(merchant: MerchantId, query = ""): string {
  const q = query.trim();
  switch (merchant) {
    case "amazon":       return amazonUrl(q);
    case "yesasia":      return `https://www.yesasia.com/global/search/${encodeURIComponent(q || "kpop")}/0-0-0-q.${encodeURIComponent(q || "kpop")}_bpt.48-en/list.html`;
    case "ktown4u":      return q ? `https://www.ktown4u.com/search?keyword=${encodeURIComponent(q)}` : "https://www.ktown4u.com/";
    case "yesstyle":     return q ? `https://www.yesstyle.com/en/list.html?q=${encodeURIComponent(q)}` : "https://www.yesstyle.com/en/home.html";
    case "vividseats":   return q ? `https://www.vividseats.com/search?searchTerm=${encodeURIComponent(q)}` : "https://www.vividseats.com/concerts";
    case "stubhub":      return q ? `https://www.stubhub.com/secure/Search?q=${encodeURIComponent(q)}` : "https://www.stubhub.com/";
    case "seatgeek":     return q ? `https://seatgeek.com/search?search=${encodeURIComponent(q)}` : "https://seatgeek.com/";
    case "ticketmaster": return q ? `https://www.ticketmaster.com/search?q=${encodeURIComponent(q)}` : "https://www.ticketmaster.com/";
    case "cokodive":     return q ? `https://www.cokodive.com/search?q=${encodeURIComponent(q)}` : "https://www.cokodive.com/";
  }
}

const TICKET_PROVIDER_MAP: Record<string, MerchantId> = {
  "vivid seats": "vividseats",
  "vividseats": "vividseats",
  "stubhub": "stubhub",
  "seatgeek": "seatgeek",
  "ticketmaster": "ticketmaster",
};

// Ticket provider (case-insensitive) → geo-routed /go/ redirect for the artist's listings.
export function buildTicketSearchUrl(provider: string, query: string, src = "concerts_resale"): string | null {
  if (typeof provider !== "string" || typeof query !== "string") return null;
  const merchant = TICKET_PROVIDER_MAP[provider.trim().toLowerCase()];
  if (!merchant) return null;
  const q = query.trim();
  return goUrl(merchant, { q, artist: q, src });
}

// Live, never-stale concert lookup: deep-link straight into Ticketmaster's search for a followed group.
export const concertSearchUrl = (group: string, src = "concerts_grid"): string =>
  goUrl("ticketmaster", { q: group, artist: group, src });

export const isHttpUrl = (u: unknown): u is string =>
  typeof u === "string" && /^https?:\/\//i.test(u);

// Titles like "Looks Can Kill (pre-release)" or "Prologue Single (title TBA)" would poison a
// shop search, so parentheticals are dropped and a TBA title falls back to the artist alone.
export const albumSearchTerm = (artist: string, title: string): string =>
  /tba/i.test(title) ? artist.trim() : `${artist} ${title.replace(/\(.*?\)/g, "")}`.replace(/\s+/g, " ").trim();

export const preorderUrl = (artist: string, title: string, src = "home_drop"): string =>
  goUrl("ktown4u", { q: albumSearchTerm(artist, title), artist, src });

export const albumSearchUrl = (artist: string, title: string, src = "home_drop"): string =>
  goUrl("yesasia", { q: `${albumSearchTerm(artist, title)} album`, artist, src });

// Multi-store high-converting pills for both pre-order and released albums.
export function albumStoreLinks(artist: string, title: string, src = "home_drop"): StoreLink[] {
  const term = albumSearchTerm(artist, title);
  return [
    { label: "Ktown4u ↗", merchant: "ktown4u", href: goUrl("ktown4u", { q: term, artist, src }) },
    { label: "YesAsia ↗", merchant: "yesasia", href: goUrl("yesasia", { q: `${term} album`, artist, src }) },
    { label: "Amazon ↗",  merchant: "amazon",  href: goUrl("amazon",  { q: `${term} kpop album`, artist, src }) },
  ];
}

export const merchShopUrl = (merchant: MerchantId, src = "me_merch", query = ""): string =>
  goUrl(merchant, { q: query, src });
