// node --test tests/  (Node strips the types). Local-midnight date math & drop status (src/lib/dropDates.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { getDays, dropStatus, liveDrops } from "../src/lib/dropDates.ts";

test("getDays parses YYYY-MM-DD as local midnight (no UTC off-by-one drift)", () => {
  // Late night local time (23:45) — under old UTC parsing this drifted by 1 day in negative UTC offsets.
  const lateNight = new Date(2026, 11, 1, 23, 45, 0); // Dec 1, 2026 23:45 local
  assert.equal(getDays("2026-12-01", lateNight), 0);
  assert.equal(getDays("2026-12-02", lateNight), 1);
  assert.equal(getDays("2026-11-30", lateNight), -1);

  // Early morning local time (00:15) — under old UTC parsing this drifted in positive UTC offsets (KST).
  const earlyMorning = new Date(2026, 11, 1, 0, 15, 0); // Dec 1, 2026 00:15 local
  assert.equal(getDays("2026-12-01", earlyMorning), 0);
  assert.equal(getDays("2026-12-02", earlyMorning), 1);
  assert.equal(getDays("2026-11-30", earlyMorning), -1);
});

test("dropStatus classifies upcoming, today, new, recent past, and expired (>14d) drops", () => {
  const now = new Date(2026, 11, 1, 12, 0, 0); // Dec 1, 2026

  assert.deepEqual(dropStatus("2026-12-05", now), { label: "In 4 days", upcoming: true, hidden: false, days: 4 });
  assert.deepEqual(dropStatus("2026-12-02", now), { label: "Tomorrow", upcoming: true, hidden: false, days: 1 });
  assert.deepEqual(dropStatus("2026-12-01", now), { label: "Today 🎉", upcoming: true, hidden: false, days: 0 });
  assert.deepEqual(dropStatus("2026-11-30", now), { label: "New", upcoming: false, hidden: false, days: -1 });
  assert.deepEqual(dropStatus("2026-11-29", now), { label: "New", upcoming: false, hidden: false, days: -2 });
  assert.deepEqual(dropStatus("2026-11-25", now), { label: "Released 6 days ago", upcoming: false, hidden: false, days: -6 });
  assert.deepEqual(dropStatus("2026-11-17", now), { label: "Released 14 days ago", upcoming: false, hidden: false, days: -14 });
  assert.deepEqual(dropStatus("2026-11-16", now), { label: "", upcoming: false, hidden: true, days: -15 });
});

test("liveDrops filters expired items and sorts upcoming soonest-first then recent past", () => {
  const now = new Date(2026, 11, 1, 12, 0, 0); // Dec 1, 2026
  const sample = [
    { id: "old",      date: "2026-11-01" },
    { id: "past6",    date: "2026-11-25" },
    { id: "future10", date: "2026-12-11" },
    { id: "past1",    date: "2026-11-30" },
    { id: "future3",  date: "2026-12-04" },
    { id: "today",    date: "2026-12-01" },
  ];
  const ordered = liveDrops(sample, now).map(x => x.item.id);
  assert.deepEqual(ordered, ["today", "future3", "future10", "past1", "past6"]);
});
