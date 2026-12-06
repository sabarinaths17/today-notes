/**
 * The output view of a code block. Only some kinds of code can be shown as output:
 * add a kind here and its blocks get the eye button.
 */
import type { Mode } from "./files";

export interface Palette {
  bg: string;
  text: string;
  muted: string;
  line: string;
  accent: string;
}

export const canPreview = (mode: Mode) => mode === "HTML" || mode === "MD";

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** HTML is shown as a browser would show it. A missing doctype would force quirks mode. */
function htmlOutput(source: string): string {
  return /^\s*<!doctype/i.test(source) ? source : `<!doctype html>\n${source}`;
}

function markdownDocument(body: string, p: Palette): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
:root { color-scheme: ${isDark(p.bg) ? "dark" : "light"}; }
body { margin: 0; padding: 10px 14px; background: ${p.bg}; color: ${p.text}; font: 15px/1.6 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; overflow-wrap: anywhere; }
h1, h2, h3, h4, h5, h6 { line-height: 1.3; margin: 1em 0 0.4em; }
h1:first-child, h2:first-child, h3:first-child, p:first-child { margin-top: 0; }
h1 { font-size: 1.7em; } h2 { font-size: 1.45em; } h3 { font-size: 1.25em; } h4 { font-size: 1.1em; } h5 { font-size: 1em; } h6 { font-size: 0.9em; color: ${p.muted}; }
a { color: ${p.accent}; }
hr { border: 0; border-top: 1.5px solid ${p.line}; margin: 1em 0; }
code, pre { font-family: "Cascadia Code", Consolas, monospace; font-size: 0.9em; }
code { padding: 1px 4px; border-radius: 4px; background: ${p.line}; }
pre { padding: 8px 10px; border-radius: 8px; background: ${p.line}; overflow-x: auto; }
pre code { padding: 0; background: none; }
blockquote { margin: 0.8em 0; padding-left: 12px; border-left: 3px solid ${p.accent}; color: ${p.muted}; }
table { border-collapse: collapse; }
th, td { border: 1px solid ${p.line}; padding: 3px 8px; }
img { max-width: 100%; }
li.task, li:has(> input[type="checkbox"]) { list-style: none; }
li > input[type="checkbox"] { margin: 0 0.4em 0 -1.4em; }
</style>
</head>
<body>
${body}
</body>
</html>`;
}

function isDark(color: string): boolean {
  const hex = /^#([0-9a-f]{6})/i.exec(color.trim());
  if (!hex) return false;
  const n = parseInt(hex[1], 16);
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 128;
}

/** A complete page for a sandboxed frame. Scripts never run there. */
export async function previewDocument(mode: Mode, source: string, palette: Palette): Promise<string> {
  if (mode === "HTML") return htmlOutput(source);
  if (mode === "MD") {
    // Loaded only when needed, so it costs nothing at startup.
    const { marked } = await import("marked");
    return markdownDocument((await marked.parse(source)).trimEnd(), palette);
  }
  return `<!doctype html><body><pre>${escape(source)}</pre>`;
}
