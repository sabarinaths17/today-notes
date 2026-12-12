/** The Notes mode editor: permanent elements drawn over plain Markdown. */
import { Extension, Facet, Prec, Range } from "@codemirror/state";
import {
  Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate, WidgetType, keymap,
} from "@codemirror/view";
import { onPhone } from "../lib/phone";
import { backspace, deleteForward, enter, format, indent, link, makeBullet, makeTask, outdent } from "./commands";
import { hiddenPrefix, pendingDivider, permanentElements } from "./rules";
import { FormatType, isList, normalizeUrl, parseInline, parseLine } from "./syntax";

class MarkerWidget extends WidgetType {
  constructor(readonly kind: "bullet" | "number" | "task", readonly label: string) {
    super();
  }
  eq(other: MarkerWidget) {
    return other.kind === this.kind && other.label === this.label;
  }
  toDOM() {
    const el = document.createElement("span");
    el.className = `marker marker-${this.kind}`;
    if (this.kind === "task") {
      const box = el.appendChild(document.createElement("span"));
      box.className = this.label ? "box checked" : "box";
      box.setAttribute("role", "checkbox");
      box.setAttribute("aria-checked", String(!!this.label));
    } else {
      el.textContent = this.label;
    }
    return el;
  }
  ignoreEvent() {
    return false;
  }
}

class DividerWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const el = document.createElement("span");
    el.className = "divider";
    el.setAttribute("role", "separator");
    return el;
  }
}

const hidden = Decoration.replace({});

/** What to do with a link that was clicked. The page supplies it. */
export const linkOpener = Facet.define<(url: string) => void, (url: string) => void>({
  combine: (values) => values[0] ?? (() => {}),
});

const inlineMarks: Record<FormatType, Decoration> = {
  bold: Decoration.mark({ class: "f-bold" }),
  italic: Decoration.mark({ class: "f-italic" }),
  strike: Decoration.mark({ class: "f-strike" }),
  underline: Decoration.mark({ class: "f-underline" }),
};

function build(view: EditorView) {
  const decorations: Range<Decoration>[] = [];
  const atomic: Range<Decoration>[] = [];
  const hide = (from: number, to: number, deco: Decoration) => {
    decorations.push(deco.range(from, to));
    atomic.push(deco.range(from, to));
  };
  const { state } = view;
  // Lines under a checked checkbox (deeper indent) are crossed off, but their own boxes stay as they are.
  const crossed = new Set<number>();
  let doneDepth = -1;
  for (let n = 1; n <= state.doc.lines; n++) {
    const info = parseLine(state.doc.line(n).text);
    if (!isList(info.kind)) doneDepth = -1;
    else if (doneDepth >= 0 && info.depth > doneDepth) crossed.add(n);
    else doneDepth = info.kind === "task" && info.checked ? info.depth : -1;
  }
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to; ) {
      const line = state.doc.lineAt(pos);
      pos = line.to + 1;
      const info = parseLine(line.text);
      const prefix = hiddenPrefix(state, line.from, line.text);
      if (info.kind === "divider") {
        if (prefix) hide(line.from, line.to, Decoration.replace({ widget: new DividerWidget() }));
        continue;
      }
      if (info.kind === "heading") {
        decorations.push(Decoration.line({ class: `h h${info.level}` }).range(line.from));
        hide(line.from, line.from + prefix, hidden);
      } else if (info.kind !== "text") {
        decorations.push(Decoration.line({
          class: (info.kind === "task" && info.checked) || crossed.has(line.number) ? "item done" : "item",
          attributes: { style: `--depth:${info.depth}` },
        }).range(line.from));
        const label = info.kind === "bullet" ? ["•", "◦", "▪"][info.depth % 3]
          : info.kind === "number" ? `${info.num}.`
          : info.checked ? "x" : "";
        hide(line.from, line.from + prefix,
          Decoration.replace({ widget: new MarkerWidget(info.kind as "bullet", label) }));
      }
      for (const s of parseInline(line.text)) {
        if (s.from < prefix) continue;
        hide(line.from + s.from, line.from + s.contentFrom, hidden);
        const mark = s.type === "link"
          ? Decoration.mark({ class: "f-link", attributes: { title: s.url!, "data-url": s.url! } })
          : inlineMarks[s.type];
        decorations.push(mark.range(line.from + s.contentFrom, line.from + s.contentTo));
        hide(line.from + s.contentTo, line.from + s.to, hidden);
      }
    }
  }
  return { decorations: Decoration.set(decorations, true), atomic: Decoration.set(atomic, true) };
}

const elements = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    atomic: DecorationSet;
    constructor(view: EditorView) {
      ({ decorations: this.decorations, atomic: this.atomic } = build(view));
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged ||
          u.startState.field(pendingDivider) !== u.state.field(pendingDivider)) {
        ({ decorations: this.decorations, atomic: this.atomic } = build(u.view));
      }
    }
  },
  {
    decorations: (v) => v.decorations,
    provide: (plugin) =>
      EditorView.atomicRanges.of((view) => view.plugin(plugin)?.atomic ?? Decoration.none),
  },
);

const toggleCheckbox = EditorView.domEventHandlers({
  mousedown(event, view) {
    const target = event.target as HTMLElement;
    if (event.button !== 0 || !target.classList.contains("box")) return false;
    event.preventDefault();
    const line = view.state.doc.lineAt(view.posAtDOM(target));
    const info = parseLine(line.text);
    if (info.kind !== "task") return false;
    const at = line.from + info.prefix - 3;
    view.dispatch({
      changes: { from: at, to: at + 1, insert: info.checked ? " " : "x" },
      userEvent: "input.toggle",
    });
    return true;
  },
});

// A link opens on a plain click when the note is read-only, and on Ctrl+click while editing.
const openLinks = EditorView.domEventHandlers({
  click(event, view) {
    const target = (event.target as HTMLElement).closest?.(".f-link") as HTMLElement | null;
    if (!target?.dataset.url || event.button !== 0) return false;
    if (!view.state.readOnly && !event.ctrlKey) return false;
    event.preventDefault();
    view.state.facet(linkOpener)(target.dataset.url);
    return true;
  },
  // Pasting an address over selected text makes that text a link.
  paste(event, view) {
    const { from, to, empty } = view.state.selection.main;
    const text = event.clipboardData?.getData("text/plain").trim() ?? "";
    if (empty || !/^(https?:\/\/|mailto:)/i.test(text) || !normalizeUrl(text)) return false;
    if (!link(text)({ state: view.state, dispatch: view.dispatch })) return false;
    event.preventDefault();
    return from !== to;
  },
});

export const notesEditor: Extension = [
  permanentElements,
  elements,
  toggleCheckbox,
  openLinks,
  EditorView.lineWrapping,
  Prec.high(keymap.of([
    { key: "Enter", run: enter, shift: enter },
    { key: "Backspace", run: backspace, shift: backspace },
    { key: "Delete", run: deleteForward },
    { key: "Tab", run: indent, shift: outdent },
    { key: "Mod-l", run: makeTask },
    { key: "Mod-.", run: makeBullet },
    { key: "Mod-b", run: format("bold") },
    { key: "Mod-i", run: format("italic") },
    { key: "Mod-u", run: format("underline") },
    { key: "Mod-t", run: format("strike") },
    { key: "Mod-Shift-x", run: format("strike") },
  ])),
  EditorView.contentAttributes.of({
    spellcheck: "true",
    "aria-label": "Note",
    // CodeMirror turns these off; a phone keyboard is expected to have them.
    ...(onPhone ? { autocorrect: "on", autocapitalize: "sentences" } : {}),
  }),
];
