import { describe, expect, it } from "vitest";
import { addTab, closeTab, parseTabs, restoreTabs, stepTab } from "../src/lib/tabs";

const a = "Notes/2026/DEC/11-12-26.md";
const b = "HTML/2026/DEC/12-12-26.html";
const c = "Notes/2026/DEC/13-12-26.md";

describe("tabs", () => {
  it("opens a file once", () => {
    expect(addTab([a], b)).toEqual([a, b]);
    expect(addTab([a, b], a)).toEqual([a, b]);
  });

  it("shows the right neighbour after closing, or the left one at the end", () => {
    expect(closeTab([a, b, c], b)).toEqual({ tabs: [a, c], next: c });
    expect(closeTab([a, b, c], c)).toEqual({ tabs: [a, b], next: b });
    expect(closeTab([a], a)).toEqual({ tabs: [], next: null });
  });

  it("cycles both ways", () => {
    expect(stepTab([a, b, c], c, 1)).toBe(a);
    expect(stepTab([a, b, c], a, -1)).toBe(c);
    expect(stepTab([a], a, 1)).toBe(a);
  });

  it("ignores a damaged or foreign list", () => {
    expect(parseTabs(null)).toEqual([]);
    expect(parseTabs("{")).toEqual([]);
    expect(parseTabs("{}")).toEqual([]);
    expect(parseTabs(JSON.stringify([a, "../secret", 4, a, b]))).toEqual([a, b]);
  });

  it("starts with the old tabs and today's", () => {
    expect(restoreTabs([a, b], [a, b, c], c)).toEqual([a, b, c]);
    expect(restoreTabs([c, a], [a, c], c)).toEqual([c, a]);
  });

  it("drops deleted files only when the file list holds today's", () => {
    expect(restoreTabs([a, b], [b, c], c)).toEqual([b, c]);
    expect(restoreTabs([a, b], [], c)).toEqual([a, b, c]);
  });
});
