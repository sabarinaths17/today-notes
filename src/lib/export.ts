/** Turns a day's file into plain text, Markdown or HTML for "Save as". */
import { LineInfo, Span, isList, parseInline, parseLine, plainText } from "../editor/syntax";
import { Mode, splitBlocks, splitCode } from "./files";
import { languageLabel } from "./languages";

export const FORMATS = [
  { ext: "txt", label: "Plain text (.txt)" },
  { ext: "md", label: "Markdown (.md)" },
  { ext: "html", label: "HTML (.html)" },
] as const;
export type Format = (typeof FORMATS)[number]["ext"];

/** The blocks of a day as one document, without the block separators. */
const merge = (text: string) =>
  splitBlocks(text).map((b) => b.replace(/\n+$/, "")).filter((b) => b.trim()).join("\n\n");

const withNewline = (text: string) => (text ? `${text}\n` : "");

function textLine(line: string): string {
  const info = parseLine(line);
  if (info.kind === "divider") return "----------";
  const marker = info.kind === "task" ? (info.checked ? "[x] " : "[ ] ")
    : info.kind === "bullet" ? "• "
    : info.kind === "number" ? `${info.num}. `
    : "";
  return "    ".repeat(info.depth) + marker + plainText(line, true);
}

/** A "---" directly under text would turn that text into a heading elsewhere. */
function markdownNotes(text: string): string {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    if (line === "---" && out.at(-1)?.trim()) out.push("");
    out.push(line);
  }
  return out.join("\n");
}

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const TAGS = { bold: "strong", italic: "em", strike: "s", underline: "u" } as const;

const attribute = (text: string) => escape(text).replace(/"/g, "&quot;");
const tagFor = (s: Span) => s.type === "link"
  ? { open: `<a href="${attribute(s.url!)}">`, close: "</a>" }
  : { open: `<${TAGS[s.type]}>`, close: `</${TAGS[s.type]}>` };

function inlineHtml(text: string): string {
  const spans = parseInline(text);
  let out = "";
  let open: Span[] = [];
  for (let i = 0; i < text.length; i++) {
    if (spans.some((s) => (i >= s.from && i < s.contentFrom) || (i >= s.contentTo && i < s.to))) continue;
    const want = spans.filter((s) => i >= s.contentFrom && i < s.contentTo);
    // Keep the tags both runs share open, so a link around bold text stays one link.
    let keep = 0;
    while (keep < open.length && keep < want.length && open[keep] === want[keep]) keep++;
    for (let k = open.length - 1; k >= keep; k--) out += tagFor(open[k]).close;
    for (let k = keep; k < want.length; k++) out += tagFor(want[k]).open;
    open = want;
    out += escape(text[i]);
  }
  for (let k = open.length - 1; k >= 0; k--) out += tagFor(open[k]).close;
  return out;
}

/** Matches what Notes mode shows: every line is its own element. */
function notesHtml(text: string): string {
  const out: string[] = [];
  const lists: { tag: "ul" | "ol"; depth: number }[] = [];
  let paragraph: string[] = [];
  const endParagraph = () => {
    if (paragraph.length) out.push(`<p>${paragraph.join("<br>\n")}</p>`);
    paragraph = [];
  };
  const endList = () => out.push(`</li></${lists.pop()!.tag}>`);
  const item = (info: LineInfo, content: string) => {
    const tag = info.kind === "number" ? "ol" : "ul";
    while (lists.length && lists.at(-1)!.depth > info.depth) endList();
    const top = lists.at(-1);
    if (top && top.depth === info.depth && top.tag !== tag) endList();
    if (lists.at(-1)?.depth === info.depth) {
      out.push("</li>");
    } else {
      lists.push({ tag, depth: info.depth });
      out.push(tag === "ol" && info.num !== 1 ? `<ol start="${info.num}">` : `<${tag}>`);
    }
    out.push(info.kind === "task"
      ? `<li class="task"><input type="checkbox" disabled${info.checked ? " checked" : ""}> ${content}`
      : `<li>${content}`);
  };

  for (const line of text.split("\n")) {
    const info = parseLine(line);
    const content = inlineHtml(line.slice(info.prefix));
    if (isList(info.kind)) {
      endParagraph();
      item(info, content);
      continue;
    }
    while (lists.length) endList();
    if (info.kind === "text" && line.trim()) {
      paragraph.push(content);
      continue;
    }
    endParagraph();
    if (info.kind === "heading") out.push(`<h${info.level}>${content}</h${info.level}>`);
    else if (info.kind === "divider") out.push("<hr>");
  }
  while (lists.length) endList();
  endParagraph();
  return out.join("\n");
}

const htmlDocument = (title: string, body: string) => `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>
body { max-width: 720px; margin: 2em auto; padding: 0 1em; font: 16px/1.6 "Segoe UI", system-ui, sans-serif; }
li.task { list-style: none; }
li.task > input { margin-left: -1.4em; }
pre { overflow-x: auto; }
</style>
</head>
<body>
${body}
</body>
</html>
`;

/** Code blocks are saved as written: text one after another, fenced in Markdown, in <pre> in HTML. */
function exportCode(name: string, text: string, format: Format): string {
  const blocks = splitCode(text)
    .map((b) => ({ ...b, text: b.text.replace(/\n+$/, "") }))
    .filter((b) => b.text.trim());
  if (format === "txt") return withNewline(blocks.map((b) => b.text).join("\n\n"));
  if (format === "md") {
    return withNewline(blocks.map((b) => {
      let fence = "```";
      while (b.text.includes(fence)) fence += "`";
      return `${fence}${b.lang === "plain" ? "" : b.lang}\n${b.text}\n${fence}`;
    }).join("\n\n"));
  }
  return htmlDocument(name, blocks.map((b) =>
    `<h3>${escape(languageLabel(b.lang))}</h3>\n<pre><code>${escape(b.text)}</code></pre>`).join("\n"));
}

export async function exportNote(mode: Mode, name: string, text: string, format: Format): Promise<string> {
  if (mode === "Code") return exportCode(name, text, format);
  const source = merge(text);
  if (mode === "Notes") {
    if (format === "txt") return withNewline(source.split("\n").map(textLine).join("\n"));
    if (format === "md") return withNewline(markdownNotes(source));
    return htmlDocument(name, notesHtml(source));
  }
  // HTML and MD modes hold source code, which is saved as written wherever it fits.
  if (mode === "HTML") {
    if (format !== "md") return withNewline(source);
    let fence = "```";
    while (source.includes(fence)) fence += "`";
    return `${fence}html\n${source}\n${fence}\n`;
  }
  if (format !== "html") return withNewline(source);
  // Loaded only when needed, so it costs nothing at startup.
  const { marked } = await import("marked");
  return htmlDocument(name, (await marked.parse(source)).trimEnd());
}
