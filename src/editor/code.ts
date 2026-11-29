/** The terminal-style editor used by HTML and MD modes. */
import { indentWithTab } from "@codemirror/commands";
import { html } from "@codemirror/lang-html";
import { markdown } from "@codemirror/lang-markdown";
import { HighlightStyle, bracketMatching, syntaxHighlighting } from "@codemirror/language";
import { Extension } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";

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
