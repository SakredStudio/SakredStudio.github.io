import { parseDrops, type Drop } from "../data/drops";
export { getDays, dropStatus, liveDrops, type DropStatus } from "./dropDates";

// Runtime copy of public/drops.json (same origin as the app). The ?d=<today> query keeps
// the browser from reusing yesterday's copy; sw.js serves /drops.json network-first.
// Resolves to null on ANY failure (offline, timeout, non-2xx, bad JSON) so the caller
// simply keeps the bundled DROPS. Hard 3 s budget via AbortController.
export const FETCH_TIMEOUT_MS = 3000;

export async function fetchDrops(): Promise<Drop[] | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const day = new Date().toISOString().slice(0, 10);
    const res = await fetch(`./drops.json?d=${day}`, { cache: "no-cache", signal: ctrl.signal });
    if (!res.ok) return null;
    return parseDrops(await res.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
