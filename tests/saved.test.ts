// Saved data on the phone (review of 2026-12-18, finding C3): what is read back is checked, and a failed
// save is reported once instead of silently lost.
import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_IDOLS, readIdols, readChecked, saveFailed, onSaveFailure } from "../src/lib/saved.ts";

test("the saved groups load as before when they are a list of ids, and fall back to the default when they are anything else", () => {
  // today's saved format: a JSON list of group ids
  assert.deepEqual(readIdols('["bts","bp","ive"]'), ["bts", "bp", "ive"]);
  assert.deepEqual(readIdols("[]"), [], "a fan who removed every group keeps an empty list");
  assert.deepEqual(readIdols(null), DEFAULT_IDOLS, "first run");
  assert.deepEqual(DEFAULT_IDOLS, ["bts", "bp"]);
  // values that used to crash the app on every start
  for (const bad of ["null", '"bts"', "42", '{"0":"bts"}', "[null]", "{not json", ""]) {
    assert.deepEqual(readIdols(bad), DEFAULT_IDOLS, bad);
  }
  assert.deepEqual(readIdols('["ive","twice",null,7]'), ["ive", "twice"], "a damaged entry is dropped, the groups stay");
  assert.notEqual(readIdols(null), DEFAULT_IDOLS, "a fresh copy each time, so the default is never changed by the app");
});

test("the checklist loads as before when it is an object of ticks, and is empty when it is anything else", () => {
  assert.deepEqual(readChecked('{"lightstick":true,"bag":false}'), { lightstick: true, bag: false });
  assert.deepEqual(readChecked(null), {});
  for (const bad of ["null", "[]", '["lightstick"]', '"x"', "7", "{not json"]) assert.deepEqual(readChecked(bad), {}, bad);
  assert.deepEqual(readChecked('{"lightstick":true,"bag":"yes","n":1}'), { lightstick: true }, "only true or false ticks are kept");
});

test("a failed save tells its listener once per session, not on every keystroke", () => {
  const seen: string[] = [];
  saveFailed("before_anyone_listens"); // must not use up the one notice
  const off = onSaveFailure((key) => seen.push(key));
  saveFailed("fandrop_idols");
  saveFailed("swaiyu_fancard");
  saveFailed("fandrop_idols");
  assert.deepEqual(seen, ["fandrop_idols"], "one notice is enough");
  off();
});
