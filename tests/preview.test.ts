import { describe, expect, it } from "vitest";
import { canPreview, previewDocument } from "../src/lib/preview";

const palette = { bg: "#fffefb", text: "#3d3929", muted: "#76705f", line: "#e3dfd2", accent: "#d97757" };

describe("output view", () => {
  it("is offered for HTML and MD only", () => {
    expect(canPreview("HTML")).toBe(true);
    expect(canPreview("MD")).toBe(true);
    expect(canPreview("Notes")).toBe(false);
  });

  it("shows HTML as written, adding a doctype when missing", async () => {
    expect(await previewDocument("HTML", "<h1>Hi</h1>", palette)).toBe("<!doctype html>\n<h1>Hi</h1>");
    const full = "<!DOCTYPE html><p>x</p>";
    expect(await previewDocument("HTML", full, palette)).toBe(full);
  });

  it("renders Markdown into a themed page", async () => {
    const doc = await previewDocument("MD", "# Title\n\n- [x] done\n\n**bold**", palette);
    expect(doc).toContain("<h1>Title</h1>");
    expect(doc).toContain("<strong>bold</strong>");
    expect(doc).toContain('type="checkbox"');
    expect(doc).toContain("background: #fffefb");
    expect(doc).toContain("color-scheme: light");
  });

  it("uses a dark colour scheme for a dark background", async () => {
    const doc = await previewDocument("MD", "x", { ...palette, bg: "#2d2a26" });
    expect(doc).toContain("color-scheme: dark");
  });
});
