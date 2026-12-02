# SOUL-STEPS — Deploying `swaiyu-go` & Plugging In Affiliate Tags

All code and tests are ready. Run these steps from `projects/k-pop-fiesta/worker/go` once `npx wrangler login` is active.

## 1. Apply the D1 table (one-time)
```powershell
cd C:\sakred-os\projects\k-pop-fiesta\worker\go
npx wrangler d1 execute swaiyu --file schema.sql --remote --yes
```

## 2. Deploy `swaiyu-go`
```powershell
npx wrangler deploy
```
Verify live health check:
```
https://swaiyu-go.mihir86-mp.workers.dev/go/health
```
(Expected: `{"ok":true,"merchants":["amazon","yesasia","ktown4u","yesstyle","vividseats","stubhub","seatgeek","ticketmaster","cokodive"]}`)

## 3. Deploy updated `swaiyu-beacon` (adds new commerce click event names)
```powershell
cd C:\sakred-os\projects\k-pop-fiesta\worker\beacon
npx wrangler deploy
```

## 4. Enable `/go` routing in the web app build (after deploy)
By default the site links directly to merchants so it works with no worker deployed. Once `swaiyu-go` is live and reachable at `/go/health`, build with `VITE_GO_BASE_URL` set (for example `VITE_GO_BASE_URL=https://swaiyu-go.mihir86-mp.workers.dev/go npm run build`).

## 5. Plug in Affiliate Tags / Secrets (zero app rebuild needed!)
Set whichever affiliate accounts are approved — you can add or rotate these anytime:

```powershell
cd C:\sakred-os\projects\k-pop-fiesta\worker\go

# Amazon Associates (per-country storefront tags)
npx wrangler secret put AMZ_TAG_US
npx wrangler secret put AMZ_TAG_CA
npx wrangler secret put AMZ_TAG_UK
npx wrangler secret put AMZ_TAG_DE
npx wrangler secret put AMZ_TAG_JP
npx wrangler secret put AMZ_TAG_IN
npx wrangler secret put AMZ_TAG_BR

# Direct K-pop retailers
npx wrangler secret put YESASIA_AID
npx wrangler secret put KTOWN4U_REF
npx wrangler secret put YESSTYLE_REWARDS_CODE
npx wrangler secret put YESSTYLE_IMPACT_PREFIX
npx wrangler secret put COKODIVE_REF

# Ticket marketplaces (Impact / Partnerize tracking link prefixes)
npx wrangler secret put IMPACT_VIVIDSEATS_PREFIX
npx wrangler secret put PARTNERIZE_STUBHUB_PREFIX
npx wrangler secret put IMPACT_SEATGEEK_PREFIX
npx wrangler secret put IMPACT_TICKETMASTER_PREFIX

# Server-side Sovrn Commerce fallback (used whenever a merchant has no direct tag)
npx wrangler secret put SOVRN_KEY

# Optional: protect /go/summary?key=...
npx wrangler secret put SUMMARY_KEY
```

## 6. Weekly `public/drops.json` Check
Every row in `public/drops.json` must cite a real article source URL (no category/section pages). Verify with:
```powershell
npm run check:drops
```
