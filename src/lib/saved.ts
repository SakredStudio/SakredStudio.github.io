// Checks for what is read back from the phone's storage, and one notice when a save fails
// (review of 2026-12-18, finding C3). No imports, so the tests can load this file directly.

export const DEFAULT_IDOLS: readonly string[] = ["bts", "bp"];

/** The saved groups: the stored list when it is a list of ids, otherwise the default. Never throws. */
export function readIdols(raw: string | null): string[] {
  try {
    const v: unknown = raw == null ? null : JSON.parse(raw);
    if (Array.isArray(v)) {
      // One damaged entry does not cost a fan the other groups.
      const ids = v.filter((x): x is string => typeof x === "string");
      if (ids.length || !v.length) return ids;
    }
  } catch { /* not JSON: fall through to the default */ }
  return [...DEFAULT_IDOLS];
}

/** The checklist ticks: the stored object when it is a plain object, otherwise empty. Only true/false is kept. */
export function readChecked(raw: string | null): Record<string, boolean> {
  try {
    const v: unknown = raw == null ? null : JSON.parse(raw);
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const out: Record<string, boolean> = {};
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) if (typeof val === "boolean") out[k] = val;
      return out;
    }
  } catch { /* not JSON */ }
  return {};
}

// ── A save that failed (storage full, private mode, blocked). The app shows one toast per session. ──
type Listener = (key: string) => void;
const listeners = new Set<Listener>();
let told = false;
/** Called by storage.save when the write threw. Tells the listeners once per session. */
export function saveFailed(key: string): void {
  if (told || !listeners.size) return; // nobody listening yet: keep the one notice for when someone is
  told = true;
  for (const fn of listeners) fn(key);
}
/** Register a listener; returns the function that removes it. */
export function onSaveFailure(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
