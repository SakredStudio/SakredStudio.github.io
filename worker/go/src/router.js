// Pure, zero-dependency geo-routed affiliate URL builder for swaiyu-go.
// Strict merchant allowlist — NEVER accepts a raw destination URL from the caller
// (immune to open-redirect abuse).

export const MERCHANTS = Object.freeze([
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

export const PLACEMENTS = Object.freeze([
  "home_hero",
  "home_drop",
  "home_preorder",
  "home_released",
  "concerts_grid",
  "concerts_resale",
  "concerts_kit",
  "concerts_merch",
  "me_merch",
]);

const PLACEMENT_SET = new Set(PLACEMENTS);

const MERCHANT_SET = new Set(MERCHANTS);

const AMAZON_STORES = Object.freeze({
  US: { domain: "www.amazon.com",    tagKey: "AMZ_TAG_US" },
  CA: { domain: "www.amazon.ca",     tagKey: "AMZ_TAG_CA" },
  GB: { domain: "www.amazon.co.uk",  tagKey: "AMZ_TAG_UK" },
  DE: { domain: "www.amazon.de",     tagKey: "AMZ_TAG_DE" },
  JP: { domain: "www.amazon.co.jp",  tagKey: "AMZ_TAG_JP" },
  IN: { domain: "www.amazon.in",     tagKey: "AMZ_TAG_IN" },
  BR: { domain: "www.amazon.com.br", tagKey: "AMZ_TAG_BR" },
});

const REGIONAL_TICKET_DOMAINS = Object.freeze({
  stubhub: {
    CA: "www.stubhub.ca",
    GB: "www.stubhub.co.uk",
    DEFAULT: "www.stubhub.com",
  },
  ticketmaster: {
    CA: "www.ticketmaster.ca",
    GB: "www.ticketmaster.co.uk",
    DEFAULT: "www.ticketmaster.com",
  },
});

export function sanitizeQuery(raw) {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
}

export function sanitizePlacement(raw) {
  if (typeof raw !== "string") return "unknown";
  const key = raw.trim().toLowerCase();
  return PLACEMENT_SET.has(key) ? key : "unknown";
}

export function normalizeCountry(raw) {
  if (typeof raw !== "string") return "XX";
  const cc = raw.trim().toUpperCase();
  if (cc === "UK") return "GB";
  return /^[A-Z]{2}$/.test(cc) ? cc : "XX";
}

function envStr(env, key) {
  const v = env && typeof env[key] === "string" ? env[key].trim() : "";
  return v || "";
}

// Amazon's programme does not pay on a link that reaches Amazon through a redirect
// ("Redirecting Link", Commission Income Statement 2(e)), so the app links to Amazon directly.
// This tells the app which store and tag fit the visitor's country. A tag is public: it is
// printed in every link.
export function amazonStore(country, env = {}) {
  const cc = normalizeCountry(country);
  const store = AMAZON_STORES[cc] || AMAZON_STORES.US;
  const tag = envStr(env, store.tagKey);
  return { domain: store.domain, tag: /^[a-z0-9-]{1,40}$/i.test(tag) ? tag : "" };
}

function appendParam(url, key, val) {
  if (!val) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}${encodeURIComponent(key)}=${encodeURIComponent(val)}`;
}

export function wrapSovrn(url, env) {
  const key = envStr(env, "SOVRN_KEY");
  if (!key) return url;
  return `https://redirect.viglink.com?key=${encodeURIComponent(key)}&u=${encodeURIComponent(url)}`;
}

// Wrap a destination URL in Partnerize's documented path-based click format:
//   https://prf.hn/click/camref:<camref>[/pubref:<pubref>]/destination:<encoded_url>
// Accepts either a bare camref (`1011lA4bc`) or an https://...prf.hn/click/... prefix
// (ending with `/destination:`, a base `/camref:...` URL, or a `{u}` template).
export function wrapPartnerize(url, prefixKey, env, placement = "unknown") {
  const raw = envStr(env, prefixKey);
  if (!raw) return wrapSovrn(url, env);

  const encoded = encodeURIComponent(url);
  const pubSeg = placement && placement !== "unknown" ? `/pubref:${encodeURIComponent(placement)}` : "";

  if (/^[a-z0-9]+$/i.test(raw)) {
    return `https://prf.hn/click/camref:${raw}${pubSeg}/destination:${encoded}`;
  }
  if (/^https:\/\//i.test(raw)) {
    if (raw.includes("{u}")) return raw.replace(/\{u\}/g, encoded);
    if (/\/destination:$/i.test(raw)) {
      const base = raw.slice(0, -"/destination:".length).replace(/\/+$/, "");
      const withPub = pubSeg && !/\/pubref:/i.test(base) ? `${base}${pubSeg}` : base;
      return `${withPub}/destination:${encoded}`;
    }
    const base = raw.replace(/\/+$/, "");
    const withPub = pubSeg && !/\/pubref:/i.test(base) ? `${base}${pubSeg}` : base;
    return `${withPub}/destination:${encoded}`;
  }
  return wrapSovrn(url, env);
}

// Wrap a destination URL with an Impact tracking prefix (or Partnerize if prefix points at prf.hn/click/).
// Supports three Impact prefix formats:
//   1. Template containing `{u}` → replaces `{u}` with encodeURIComponent(url)
//   2. Prefix ending in `=` / `?` / `&` → appends encodeURIComponent(url) directly
//   3. Base tracking URL → appends `?u=<encoded>` (or `&u=<encoded>` if `?` exists)
export function wrapTrackingPrefix(url, prefixKey, env, placement = "unknown") {
  const prefix = envStr(env, prefixKey);
  if (prefix && /^https:\/\//i.test(prefix)) {
    if (/\.?prf\.hn\/click\//i.test(prefix)) {
      return wrapPartnerize(url, prefixKey, env, placement);
    }
    const encoded = encodeURIComponent(url);
    if (prefix.includes("{u}")) return prefix.replace(/\{u\}/g, encoded);
    if (/[=?&]$/.test(prefix)) return `${prefix}${encoded}`;
    const sep = prefix.includes("?") ? "&" : "?";
    return `${prefix}${sep}u=${encoded}`;
  }
  return wrapSovrn(url, env);
}

/**
 * Resolve an allowlisted merchant + query + country into a safe HTTPS redirect URL.
 * Returns null if the merchant is not on the strict allowlist.
 */
export function resolveRedirect({ merchant, q = "", artist = "", src = "", country = "", env = {} }) {
  if (typeof merchant !== "string") return null;
  const key = merchant.trim().toLowerCase();
  if (!MERCHANT_SET.has(key)) return null;

  const query = sanitizeQuery(q) || sanitizeQuery(artist);
  const placement = sanitizePlacement(src);
  const cc = normalizeCountry(country);
  const routeCountry = cc === "XX" ? "US" : cc;

  let destination = "";

  switch (key) {
    case "amazon": {
      const store = AMAZON_STORES[routeCountry] || AMAZON_STORES.US;
      const search = query || "kpop";
      const tag = envStr(env, store.tagKey);
      destination = `https://${store.domain}/s?k=${encodeURIComponent(search)}`;
      if (tag) destination = appendParam(destination, "tag", tag);
      break;
    }

    case "yesasia": {
      const search = query || "kpop";
      const enc = encodeURIComponent(search);
      destination = `https://www.yesasia.com/global/search/${enc}/0-0-0-q.${enc}_bpt.48-en/list.html`;
      const aid = envStr(env, "YESASIA_AID");
      if (aid) destination = appendParam(destination, "aid", aid);
      else destination = wrapSovrn(destination, env);
      break;
    }

    case "ktown4u": {
      destination = query
        ? `https://www.ktown4u.com/search?keyword=${encodeURIComponent(query)}`
        : "https://www.ktown4u.com/";
      const ref = envStr(env, "KTOWN4U_REF");
      if (ref) destination = appendParam(destination, "ref", ref);
      else destination = wrapSovrn(destination, env);
      break;
    }

    case "yesstyle": {
      destination = query
        ? `https://www.yesstyle.com/en/list.html?q=${encodeURIComponent(query)}`
        : "https://www.yesstyle.com/en/home.html";
      const rco = envStr(env, "YESSTYLE_REWARDS_CODE");
      if (rco) destination = appendParam(destination, "rco", rco);
      if (envStr(env, "YESSTYLE_IMPACT_PREFIX")) {
        destination = wrapTrackingPrefix(destination, "YESSTYLE_IMPACT_PREFIX", env);
      } else if (!rco) {
        destination = wrapSovrn(destination, env);
      }
      break;
    }

    case "vividseats": {
      const base = query
        ? `https://www.vividseats.com/search?searchTerm=${encodeURIComponent(query)}`
        : "https://www.vividseats.com/concerts";
      destination = wrapTrackingPrefix(base, "IMPACT_VIVIDSEATS_PREFIX", env);
      break;
    }

    case "stubhub": {
      const domain = REGIONAL_TICKET_DOMAINS.stubhub[routeCountry] || REGIONAL_TICKET_DOMAINS.stubhub.DEFAULT;
      const base = query
        ? `https://${domain}/secure/Search?q=${encodeURIComponent(query)}`
        : `https://${domain}/`;
      destination = wrapPartnerize(base, "PARTNERIZE_STUBHUB_PREFIX", env, placement);
      break;
    }

    case "seatgeek": {
      const base = query
        ? `https://seatgeek.com/search?search=${encodeURIComponent(query)}`
        : "https://seatgeek.com/";
      destination = wrapTrackingPrefix(base, "IMPACT_SEATGEEK_PREFIX", env);
      break;
    }

    case "ticketmaster": {
      const domain = REGIONAL_TICKET_DOMAINS.ticketmaster[routeCountry] || REGIONAL_TICKET_DOMAINS.ticketmaster.DEFAULT;
      const base = query
        ? `https://${domain}/search?q=${encodeURIComponent(query)}`
        : `https://${domain}/`;
      destination = wrapTrackingPrefix(base, "IMPACT_TICKETMASTER_PREFIX", env);
      break;
    }

    case "cokodive": {
      destination = query
        ? `https://www.cokodive.com/search?q=${encodeURIComponent(query)}`
        : "https://www.cokodive.com/";
      const ref = envStr(env, "COKODIVE_REF");
      if (ref) destination = appendParam(destination, "ref", ref);
      else destination = wrapSovrn(destination, env);
      break;
    }

    default:
      return null;
  }

  return {
    merchant: key,
    placement,
    country: cc,
    destination,
  };
}
