/** The terminal-style editor used by HTML, Code and MD modes. */
import { indentWithTab } from "@codemirror/commands";
import { html } from "@codemirror/lang-html";
import { markdown } from "@codemirror/lang-markdown";
import { HighlightStyle, StreamLanguage, StreamParser, bracketMatching, syntaxHighlighting } from "@codemirror/language";
import { Extension } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { Language } from "../lib/languages";

const terminal = syntaxHighlighting(HighlightStyle.define([
  { tag: [t.tagName, t.keyword], color: "#e8956f" },
  { tag: [t.attributeName, t.propertyName], color: "#d9c06c" },
  { tag: [t.string, t.attributeValue, t.monospace], color: "#9ccc7a" },
  { tag: [t.number, t.bool, t.atom], color: "#c5a3e0" },
  { tag: [t.comment, t.meta, t.processingInstruction], color: "#7f8780" },
  { tag: [t.angleBracket, t.punctuation, t.contentSeparator], color: "#8a938c" },
  { tag: [t.link, t.url], color: "#7fc4d6", textDecoration: "underline" },
  { tag: t.heading, color: "#e8956f", fontWeight: "bold" },
  { tag: t.strong, fontWeight: "bold" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strikethrough, textDecoration: "line-through" },
]));

const common: Extension = [
  lineNumbers(),
  bracketMatching(),
  terminal,
  keymap.of([indentWithTab]),
  EditorView.darkTheme.of(true),
  EditorView.contentAttributes.of({ spellcheck: "false" }),
];

export const htmlEditor: Extension = [common, html(), EditorView.contentAttributes.of({ "aria-label": "HTML code" })];

export const markdownEditor: Extension = [
  common, markdown(), EditorView.lineWrapping,
  EditorView.contentAttributes.of({ "aria-label": "Markdown source" }),
];

/** Code mode: no language until one is loaded into the block's language slot. */
export const codeEditor: Extension = [common, EditorView.contentAttributes.of({ "aria-label": "Code" })];

const stream = (parser: StreamParser<unknown>): Extension => StreamLanguage.define(parser);

/** Highlighting for a language. Each is its own file, fetched the first time it is used. */
export async function loadLanguage(id: Language): Promise<Extension> {
  switch (id) {
    case "javascript": return (await import("@codemirror/lang-javascript")).javascript();
    case "typescript": return (await import("@codemirror/lang-javascript")).javascript({ typescript: true });
    case "json": return (await import("@codemirror/lang-json")).json();
    case "css": return (await import("@codemirror/lang-css")).css();
    case "python": return stream((await import("@codemirror/legacy-modes/mode/python")).python);
    case "sql": return stream((await import("@codemirror/legacy-modes/mode/sql")).standardSQL);
    case "shell": return stream((await import("@codemirror/legacy-modes/mode/shell")).shell);
    case "powershell": return stream((await import("@codemirror/legacy-modes/mode/powershell")).powerShell);
    case "rust": return stream((await import("@codemirror/legacy-modes/mode/rust")).rust);
    case "go": return stream((await import("@codemirror/legacy-modes/mode/go")).go);
    case "c": return stream((await import("@codemirror/legacy-modes/mode/clike")).c);
    case "cpp": return stream((await import("@codemirror/legacy-modes/mode/clike")).cpp);
    case "java": return stream((await import("@codemirror/legacy-modes/mode/clike")).java);
    case "csharp": return stream((await import("@codemirror/legacy-modes/mode/clike")).csharp);
    case "yaml": return stream((await import("@codemirror/legacy-modes/mode/yaml")).yaml);
    default: return [];
  }
}
