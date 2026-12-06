/** One day's file: stacked blocks, each with a tab bar and its own editor. */
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { Compartment, EditorState, Extension, Prec } from "@codemirror/state";
import { EditorView, drawSelection, keymap, placeholder } from "@codemirror/view";
import { codeEditor, htmlEditor, loadLanguage, markdownEditor } from "../editor/code";
import { linkOpener, notesEditor } from "../editor/notes";
import { Mode, joinBlocks, joinCode, splitBlocks, splitCode } from "../lib/files";
import { LANGUAGES, Language, isLanguage } from "../lib/languages";
import { Palette, canPreview, previewDocument } from "../lib/preview";
import { openLink } from "../lib/platform";
import { el, icon, iconButton } from "./dom";

const MODE_SETUP: Record<Mode, { editor: Extension; hint: string; tab: (n: number) => string }> = {
  Notes: { editor: notesEditor, hint: "Take a note…", tab: (n) => `Note ${n}` },
  HTML: { editor: htmlEditor, hint: "<!-- type HTML -->", tab: (n) => `block-${n}.html` },
  Code: { editor: codeEditor, hint: "// type code", tab: (n) => `block-${n}` },
  MD: { editor: markdownEditor, hint: "# type Markdown", tab: (n) => `block-${n}.md` },
};

interface Block {
  root: HTMLElement;
  label: HTMLElement;
  view: EditorView;
  lang: Language;
  /** Holds the block's highlighting, which is loaded after the block is made. */
  langSlot: Compartment;
  picker: HTMLSelectElement | null;
  peek: HTMLButtonElement | null;
  output: HTMLElement;
  /** Changes on every toggle, so a slow render never lands after the user switched back. */
  token: number;
}

/** A page that cannot be typed in: the editors stay readable and selectable. */
const lock = (on: boolean) => [EditorState.readOnly.of(on), EditorView.editable.of(!on)];

export class Page {
  readonly dom = el("div", { className: "page" });
  private blocks: Block[] = [];
  private list = el("div");
  private last: Block | null = null;
  private lockSlot = new Compartment();
  private locked = false;

  constructor(private mode: Mode, text: string, private onChange: (text: string) => void) {
    const add = el("button", { type: "button", className: "add-block", title: "Add block (Ctrl+Enter)" },
      icon("plus"), "Add block");
    add.addEventListener("click", () => this.add());
    this.dom.append(this.list, add);
    const parts = mode === "Code"
      ? splitCode(text)
      : splitBlocks(text).map((content) => ({ lang: "plain" as Language, text: content }));
    for (const part of parts) this.insert(part.text, this.blocks.length, part.lang);
  }

  get text() {
    if (this.mode === "Code") {
      return joinCode(this.blocks.map((b) => ({ lang: b.lang, text: b.view.state.doc.toString() })));
    }
    return joinBlocks(this.blocks.map((b) => b.view.state.doc.toString()));
  }

  /** The editor that last had focus, used by the formatting buttons. */
  get activeView() {
    return (this.last ?? this.blocks[0]).view;
  }

  setReadOnly(on: boolean) {
    this.locked = on;
    this.dom.classList.toggle("readonly", on);
    for (const { view, picker } of this.blocks) {
      view.dispatch({ effects: this.lockSlot.reconfigure(lock(on)) });
      if (picker) picker.disabled = on;
    }
  }

  focus() {
    const { view } = this.blocks[this.blocks.length - 1];
    view.dispatch({ selection: { anchor: view.state.doc.length }, scrollIntoView: true });
    view.focus();
  }

  destroy() {
    for (const block of this.blocks) block.view.destroy();
    this.dom.remove();
  }

  private add(after: Block | null = null) {
    if (this.locked) return;
    const index = after ? this.blocks.indexOf(after) + 1 : this.blocks.length;
    // A new block starts in the language of the one before it.
    const before = this.blocks[index - 1];
    const block = this.insert("", index, before?.lang ?? "plain");
    block.view.focus();
    block.root.scrollIntoView({ block: "nearest" });
    this.onChange(this.text);
  }

  private insert(content: string, index: number, lang: Language = "plain"): Block {
    const setup = MODE_SETUP[this.mode];
    const label = el("span");
    const chevron = icon("chevron");
    const tab = el("button", { type: "button", className: "tab" }, chevron, label);
    tab.setAttribute("aria-expanded", "true");

    const remove = iconButton("trash", "Delete block", () => {
      // A block with text needs a second click, so nothing is lost by accident.
      if (block.view.state.doc.length && !remove.classList.contains("confirm")) {
        remove.classList.add("confirm");
        remove.title = "Click again to delete";
        setTimeout(() => {
          remove.classList.remove("confirm");
          remove.title = "Delete block";
        }, 3000);
        return;
      }
      this.remove(block);
    });
    remove.classList.add("remove");

    let peek: HTMLButtonElement | null = null;
    if (canPreview(this.mode)) {
      peek = iconButton("eye", "View output", () => void this.togglePreview(block));
      peek.classList.add("peek");
      peek.setAttribute("aria-pressed", "false");
    }

    let picker: HTMLSelectElement | null = null;
    if (this.mode === "Code") {
      picker = el("select", { className: "lang", title: "Language" },
        ...LANGUAGES.map((l) => el("option", { value: l.id }, l.label)));
      picker.setAttribute("aria-label", "Language");
      picker.value = lang;
      picker.disabled = this.locked;
      picker.addEventListener("change", () => {
        if (!isLanguage(picker!.value)) return;
        this.setLanguage(block, picker!.value);
        this.onChange(this.text);
        block.view.focus();
      });
    }

    const langSlot = new Compartment();
    const body = el("div", { className: "body" });
    const output = el("div", { className: "output" });
    const root = el("section", { className: "block" },
      el("header", {}, tab, el("span", { className: "grow" }), ...(picker ? [picker] : []), ...(peek ? [peek] : []), remove),
      body, output);
    const view = new EditorView({
      parent: body,
      state: EditorState.create({
        // CodeMirror applies earlier extensions first, so mode keys win over the defaults.
        extensions: [
          Prec.highest(keymap.of([{ key: "Mod-Enter", run: () => (this.add(block), true) }])),
          setup.editor,
          linkOpener.of(openLink),
          this.lockSlot.of(lock(this.locked)),
          langSlot.of([]),
          history(),
          drawSelection(),
          EditorState.tabSize.of(4),
          placeholder(setup.hint),
          keymap.of([...historyKeymap, ...defaultKeymap]),
          EditorView.updateListener.of((u) => {
            if (u.focusChanged && u.view.hasFocus) this.last = block;
            if (u.docChanged) this.onChange(this.text);
          }),
        ],
        doc: content,
      }),
    });
    // The cursor starts on the visible side of any element on the first line.
    view.dispatch({ selection: { anchor: 0 } });
    const block: Block = { root, label, view, lang, langSlot, picker, peek, output, token: 0 };

    tab.addEventListener("click", () => {
      const open = root.classList.toggle("closed") === false;
      tab.setAttribute("aria-expanded", String(open));
    });

    if (lang !== "plain") this.setLanguage(block, lang, false);
    this.blocks.splice(index, 0, block);
    this.list.insertBefore(root, this.list.children[index] ?? null);
    this.relabel();
    return block;
  }

  /** Sets a Code block's language. Highlighting arrives a moment later, once it is loaded. */
  private setLanguage(block: Block, lang: Language, announce = true) {
    block.lang = lang;
    if (announce && block.picker) block.picker.value = lang;
    void loadLanguage(lang).then((extension) => {
      // The user may have chosen again, or removed the block, while it loaded.
      if (block.lang !== lang || !this.blocks.includes(block)) return;
      block.view.dispatch({ effects: block.langSlot.reconfigure(extension) });
    }, () => {});
  }

  /** Swaps a block between its code and its output. */
  private async togglePreview(block: Block) {
    const on = !block.root.classList.contains("previewing");
    const token = ++block.token;
    block.output.replaceChildren();
    block.root.classList.toggle("previewing", on);
    block.peek?.setAttribute("aria-pressed", String(on));
    const label = on ? "Back to code" : "View output";
    block.peek?.setAttribute("aria-label", label);
    if (block.peek) block.peek.title = label;
    if (!on) {
      if (!this.locked) block.view.focus();
      return;
    }
    const source = block.view.state.doc.toString();
    if (!source.trim()) {
      block.output.append(el("p", { className: "empty" }, "Nothing to show yet."));
      return;
    }
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(name).trim();
    const palette: Palette = {
      bg: color("--raised"), text: color("--text"), muted: color("--muted"),
      line: color("--line"), accent: color("--accent"),
    };
    const doc = await previewDocument(this.mode, source, palette);
    if (token !== block.token) return;
    const frame = el("iframe", { className: "frame", title: "Output" });
    // No scripts run here. Same-origin is only so the page can be sized to its content.
    frame.setAttribute("sandbox", "allow-same-origin");
    frame.addEventListener("load", () => {
      const inner = frame.contentDocument;
      if (!inner) return;
      // The app itself never navigates away from the page.
      inner.addEventListener("click", (e) => {
        const anchor = (e.target as Element).closest("a");
        const href = anchor?.getAttribute("href") ?? "";
        if (!anchor || href.startsWith("#")) return;
        e.preventDefault();
        // Only web and mail addresses leave the frame, and they open outside the app.
        if (/^(https?:|mailto:)/i.test(href)) openLink(anchor.href);
      });
      frame.style.height = `${Math.max(inner.documentElement.scrollHeight, 120)}px`;
    });
    frame.srcdoc = doc;
    block.output.append(frame);
  }

  private remove(block: Block) {
    const index = this.blocks.indexOf(block);
    this.blocks.splice(index, 1);
    block.view.destroy();
    block.root.remove();
    if (this.last === block) this.last = null;
    if (!this.blocks.length) this.insert("", 0);
    this.relabel();
    this.blocks[Math.max(0, index - 1)].view.focus();
    this.onChange(this.text);
  }

  private relabel() {
    this.blocks.forEach((b, i) => (b.label.textContent = MODE_SETUP[this.mode].tab(i + 1)));
  }
}
