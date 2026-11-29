/** One day's file: stacked blocks, each with a tab bar and its own editor. */
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { EditorState, Extension, Prec } from "@codemirror/state";
import { EditorView, drawSelection, keymap, placeholder } from "@codemirror/view";
import { htmlEditor, markdownEditor } from "../editor/code";
import { notesEditor } from "../editor/notes";
import { Mode, joinBlocks, splitBlocks } from "../lib/files";
import { el, icon, iconButton } from "./dom";

const MODE_SETUP: Record<Mode, { editor: Extension; hint: string; tab: (n: number) => string }> = {
  Notes: { editor: notesEditor, hint: "Take a note…", tab: (n) => `Note ${n}` },
  HTML: { editor: htmlEditor, hint: "<!-- type HTML -->", tab: (n) => `block-${n}.html` },
  MD: { editor: markdownEditor, hint: "# type Markdown", tab: (n) => `block-${n}.md` },
};

interface Block {
  root: HTMLElement;
  label: HTMLElement;
  view: EditorView;
}

export class Page {
  readonly dom = el("div", { className: "page" });
  private blocks: Block[] = [];
  private list = el("div");
  private last: Block | null = null;

  constructor(private mode: Mode, text: string, private onChange: (text: string) => void) {
    const add = el("button", { type: "button", className: "add-block", title: "Add block (Ctrl+Enter)" },
      icon("plus"), "Add block");
    add.addEventListener("click", () => this.add());
    this.dom.append(this.list, add);
    for (const content of splitBlocks(text)) this.insert(content, this.blocks.length);
  }

  get text() {
    return joinBlocks(this.blocks.map((b) => b.view.state.doc.toString()));
  }

  /** The editor that last had focus, used by the formatting buttons. */
  get activeView() {
    return (this.last ?? this.blocks[0]).view;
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
    const index = after ? this.blocks.indexOf(after) + 1 : this.blocks.length;
    const block = this.insert("", index);
    block.view.focus();
    block.root.scrollIntoView({ block: "nearest" });
    this.onChange(this.text);
  }

  private insert(content: string, index: number): Block {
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

    const body = el("div", { className: "body" });
    const root = el("section", { className: "block" }, el("header", {}, tab, remove), body);
    const view = new EditorView({
      parent: body,
      state: EditorState.create({
        // CodeMirror applies earlier extensions first, so mode keys win over the defaults.
        extensions: [
          Prec.highest(keymap.of([{ key: "Mod-Enter", run: () => (this.add(block), true) }])),
          setup.editor,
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
    const block: Block = { root, label, view };

    tab.addEventListener("click", () => {
      const open = root.classList.toggle("closed") === false;
      tab.setAttribute("aria-expanded", String(open));
    });

    this.blocks.splice(index, 0, block);
    this.list.insertBefore(root, this.list.children[index] ?? null);
    this.relabel();
    return block;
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
