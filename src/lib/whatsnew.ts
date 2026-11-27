// Version, feedback link and one "what's new" line per version (product polish Job 6, 2026-11-26).
// Feedback = a plain mailto to the address privacy.html already lists, with the version in the subject
// (same pattern as Bonrapi / Chanda). The app itself sends nothing.
// "What's new" shows once per version to people who used the app before, never on a first run,
// and hides for good when dismissed. Stored in this device's localStorage only.

export const APP_VERSION = "2.1";
export const FEEDBACK_EMAIL = "sakredfamily@gmail.com";
export const WHATS_NEW_KEY = "swaiyu_whatsNewSeen";

/** Facts from git log since v2 (d3f2cad, 2026-10-20): e43a8aa Fan Card years, plus the feedback link itself. */
export const WHATS_NEW_LINE = "New: a Send feedback link at the bottom of Me, and the Fan Card “stan since” year now goes from 2000 to this year.";

export function feedbackHref(version: string = APP_VERSION): string {
  const subject = `Swaiyu feedback v${version}`;
  const body = `\n\n---\nSwaiyu v${version}`;
  return `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/**
 * What to do at start-up:
 *  'show'  = returning user who has not seen this version's line,
 *  'stamp' = first run: record the version quietly so the line never shows,
 *  'none'  = already seen.
 */
export function whatsNewAction(seen: string | null, usedBefore: boolean, version: string = APP_VERSION): "show" | "stamp" | "none" {
  if (seen === version) return "none";
  if (!seen && !usedBefore) return "stamp";
  return "show";
}

export function readSeen(): string | null {
  try { return localStorage.getItem(WHATS_NEW_KEY); } catch { return null; }
}
export function markSeen(version: string = APP_VERSION): void {
  try { localStorage.setItem(WHATS_NEW_KEY, version); } catch { /* storage blocked */ }
}
