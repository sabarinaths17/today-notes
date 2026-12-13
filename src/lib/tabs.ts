/** The list of open tabs: each one is a day's file, by path. No DOM, no storage. */
import { parsePath } from "./files";

export const addTab = (tabs: string[], path: string) => (tabs.includes(path) ? tabs : [...tabs, path]);

/** Removes a tab. `next` is the one to show if it was on screen: its right neighbour, else its left. */
export function closeTab(tabs: string[], path: string): { tabs: string[]; next: string | null } {
  const at = tabs.indexOf(path);
  const left = tabs.filter((t) => t !== path);
  return { tabs: left, next: left[Math.min(Math.max(at, 0), left.length - 1)] ?? null };
}

/** The tab `by` places along from `from`, going round at the ends. */
export function stepTab(tabs: string[], from: string, by: number): string {
  const at = tabs.indexOf(from) + by;
  return tabs[((at % tabs.length) + tabs.length) % tabs.length];
}

/** Reads the remembered list, dropping anything that is not a note file. */
export function parseTabs(saved: string | null): string[] {
  try {
    const list: unknown = JSON.parse(saved ?? "[]");
    if (!Array.isArray(list)) return [];
    return [...new Set(list.filter((p): p is string => typeof p === "string" && !!parsePath(p)))];
  } catch {
    return [];
  }
}

/**
 * The tabs to start with: those left open last time, then today's.
 * Files that are gone are dropped, but only when the file list can be trusted,
 * which is when it holds today's file (just opened, so it must be there).
 */
export function restoreTabs(saved: string[], existing: string[], today: string): string[] {
  const kept = existing.includes(today) ? saved.filter((p) => existing.includes(p)) : saved;
  return addTab(kept, today);
}
