-- swaiyu-go D1 schema. Apply once with:
--   wrangler d1 execute swaiyu --file schema.sql --remote
-- Anonymous affiliate click attribution only. No IP, user agent, cookies, or user ID.

CREATE TABLE IF NOT EXISTS affiliate_clicks (
  day       TEXT NOT NULL,               -- 'yyyy-mm-dd' (UTC)
  merchant  TEXT NOT NULL,               -- allowlisted merchant key (e.g. 'amazon', 'ktown4u')
  placement TEXT NOT NULL,               -- sanitized placement tag (e.g. 'home_hero', 'concerts_resale')
  country   TEXT NOT NULL,               -- request.cf.country (2 letters) or 'XX'
  count     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, merchant, placement, country)
);
