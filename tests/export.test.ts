import { describe, expect, test } from "vitest";
import { exportNote } from "../src/lib/export";

const day = [
  "# Plan",
  "- [ ] **Buy** milk",
  "\t- [x] _oat_",
  "1. one",
  "2. two",
  "text <b> & <u>under</u>",
  "---",
  "<!-- block -->",
  "- ~~old~~",
].join("\n");

const body = (html: string) => html.slice(html.indexOf("<body>") + 7, html.indexOf("\n</body>"));

describe("save as, Notes mode", () => {
  test("plain text drops the syntax and keeps the structure", async () => {
    expect(await exportNote("Notes", "29-11-26", day, "txt")).toBe(
      "Plan\n[ ] Buy milk\n    [x] oat\n1. one\n2. two\ntext <b> & under\n----------\n\n• old\n");
  });

  test("Markdown has no block separators and keeps dividers as dividers", async () => {
    const md = await exportNote("Notes", "29-11-26", day, "md");
    expect(md).not.toContain("<!-- block -->");
    expect(md).toContain("<u>under</u>\n\n---\n\n- ~~old~~\n");
  });

  test("HTML nests lists and escapes text", async () => {
    expect(body(await exportNote("Notes", "29-11-26", day, "html"))).toBe([
      "<h1>Plan</h1>",
      "<ul>",
      '<li class="task"><input type="checkbox" disabled> <strong>Buy</strong> milk',
      "<ul>",
      '<li class="task"><input type="checkbox" disabled checked> <em>oat</em>',
      "</li></ul>",
      "</li></ul>",
      "<ol>",
      "<li>one",
      "</li>",
      "<li>two",
      "</li></ol>",
      "<p>text &lt;b&gt; &amp; <u>under</u></p>",
      "<hr>",
      "<ul>",
      "<li><s>old</s>",
      "</li></ul>",
    ].join("\n"));
  });
});

describe("save as, code modes", () => {
  test("HTML code is saved as written, and fenced in Markdown", async () => {
    const code = "<p>a</p>\n<!-- block -->\n<p>b</p>";
    expect(await exportNote("HTML", "d", code, "html")).toBe("<p>a</p>\n\n<p>b</p>\n");
    expect(await exportNote("HTML", "d", code, "md")).toBe("```html\n<p>a</p>\n\n<p>b</p>\n```\n");
  });

  test("Markdown source is rendered for HTML", async () => {
    expect(await exportNote("MD", "d", "# T\n\n`x`", "txt")).toBe("# T\n\n`x`\n");
    expect(body(await exportNote("MD", "d", "# T\n\n`x`", "html"))).toBe("<h1>T</h1>\n<p><code>x</code></p>");
  });
});

describe("links in a saved copy", () => {
  const text = "Read [the *docs*](https://example.com/a?x=1&y=2) today";
  test("plain text keeps the address after the words", async () => {
    expect(await exportNote("Notes", "d", text, "txt")).toBe("Read the docs (https://example.com/a?x=1&y=2) today\n");
  });
  test("HTML makes a real link", async () => {
    const html = await exportNote("Notes", "d", text, "html");
    expect(html).toContain('<a href="https://example.com/a?x=1&amp;y=2">the <em>docs</em></a>');
  });
  test("Markdown keeps the source", async () => {
    expect(await exportNote("Notes", "d", text, "md")).toBe(text + "\n");
  });
});

describe("Code blocks in a saved copy", () => {
  const file = "<!-- block python -->\nprint('<hi>')\n<!-- block plain -->\n\n<!-- block json -->\n{\"a\": 1}\n";
  test("plain text is the code one block after another", async () => {
    expect(await exportNote("Code", "d", file, "txt")).toBe("print('<hi>')\n\n{\"a\": 1}\n");
  });
  test("Markdown fences each block with its language", async () => {
    expect(await exportNote("Code", "d", file, "md")).toBe("```python\nprint('<hi>')\n```\n\n```json\n{\"a\": 1}\n```\n");
  });
  test("HTML escapes the code", async () => {
    const html = await exportNote("Code", "d", file, "html");
    expect(html).toContain("<pre><code>print('&lt;hi&gt;')</code></pre>");
    expect(html).toContain("<h3>JSON</h3>");
  });
});
