// node --test tests/  (Node strips the types). The "what's new" line and feedback link (src/lib/whatsnew.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { whatsNewAction, feedbackHref, APP_VERSION, FEEDBACK_EMAIL } from "../src/lib/whatsnew.ts";

test("what's new: never on a first run, once per version for returning users", () => {
  assert.equal(whatsNewAction(null, false), "stamp");
  assert.equal(whatsNewAction(null, true), "show");
  assert.equal(whatsNewAction("2.0", true), "show");
  assert.equal(whatsNewAction(APP_VERSION, true), "none");
  assert.equal(whatsNewAction(APP_VERSION, false), "none");
});

test("feedback link carries the version and the privacy-page address", () => {
  const href = feedbackHref("9.9");
  assert.ok(href.startsWith(`mailto:${FEEDBACK_EMAIL}?subject=`));
  assert.ok(decodeURIComponent(href).includes("Swaiyu feedback v9.9"));
});
