# `swaiyu-go` — First-Party Geo-Routed Affiliate Redirect Worker

Zero-dependency, `$0`-infra Cloudflare Worker that powers all outbound commerce links in Swaiyu.

## Why first-party `/go/`?
- **Adblock-proof**: Requests hit our own Cloudflare Worker instead of third-party JS rewriters (`vglnk.js`) that EasyPrivacy/AdGuard block.
- **Zero JS race condition**: Pure HTTP `302` redirect — works in TWA, Android Chrome, Safari, and in-app browsers.
- **Hot-swappable affiliate tags**: Add or rotate Amazon Associates, YesAsia, Impact, Partnerize, or Sovrn credentials via `wrangler secret put` with **zero app/TWA rebuild**.
- **Open-redirect proof**: Strict 9-merchant allowlist (`amazon`, `yesasia`, `ktown4u`, `yesstyle`, `vividseats`, `stubhub`, `seatgeek`, `ticketmaster`, `cokodive`); never accepts raw URLs from query params.
- **PII-free click attribution**: Logs only `(day, merchant, placement, country, count)` into the shared `swaiyu` D1 database.

## Endpoints
- `GET /go/:merchant?q=<query>&artist=<artist>&src=<placement>` → `302` redirect
- `GET /go/health` → `{ ok: true, merchants: [...] }`
- `GET /go/summary?key=<SUMMARY_KEY>` → 30-day click breakdown by merchant & placement

## Local test
```bash
node --test worker/go/tests/*.test.mjs
```

See [SOUL-STEPS.md](./SOUL-STEPS.md) for deployment and affiliate tag setup commands.
