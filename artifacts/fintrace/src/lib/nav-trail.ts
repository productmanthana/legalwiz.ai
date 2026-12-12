/**
 * Remembers the screens this tab has visited so a Back button can return to the last
 * *different* screen. The browser's own back button does not drive the app when it is
 * shown inside an embedded frame, and clicking the same sidebar link twice repeats the
 * same URL — both make `history.back()` look like it does nothing.
 */
const KEY = "jk-nav-trail";
const MAX = 40;

function read(): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function write(trail: string[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(trail.slice(-MAX)));
  } catch {
    // Storage unavailable: the Back button falls back to the browser history.
  }
}

/** Call on every route change. Repeated visits of the same screen are collapsed. */
export function recordVisit(path: string) {
  const trail = read();
  if (trail[trail.length - 1] === path) return;
  trail.push(path);
  write(trail);
}

/** The screen visited just before `current`, or null when this tab has no earlier screen. */
export function previousVisit(current: string): string | null {
  const trail = read();
  let i = trail.length - 1;
  while (i >= 0 && trail[i] === current) i--;
  if (i < 0) return null;
  const prev = trail[i]!;
  write(trail.slice(0, i));
  return prev;
}
