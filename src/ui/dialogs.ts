/** The small windows: "Save as", Settings and the shortcut list. */
import { FORMATS, Format } from "../lib/export";
import { Folder, folders } from "../lib/platform";
import { el, iconButton } from "./dom";

function modal(title: string, ...content: Node[]) {
  const dom = el("dialog", { className: "modal" });
  const close = iconButton("close", "Close", () => dom.close());
  dom.append(el("header", {}, el("h2", {}, title), close), ...content);
  dom.setAttribute("aria-label", title);
  document.body.append(dom);
  return dom;
}

const textButton = (label: string, onClick: () => void) => {
  const button = el("button", { type: "button", className: "action" }, label);
  button.addEventListener("click", onClick);
  return button;
};

export function createSaveAs(save: (format: Format) => void) {
  const dom = modal("Save as", el("div", { className: "choices" },
    ...FORMATS.map(({ ext, label }, i) => Object.assign(textButton(label, () => {
      dom.close();
      save(ext);
    }), { autofocus: i === 0 }))));
  return { open: () => dom.showModal() };
}

const SHORTCUTS: [string, string][] = [
  ["Ctrl+B / I / U", "Bold, italic, underline"],
  ["Ctrl+T", "Strikethrough"],
  ["Ctrl+L", "Checkbox on this line"],
  ["Ctrl+.", "Bullet on this line"],
  ["Tab / Shift+Tab", "Indent / outdent a list item"],
  ["Ctrl+Enter", "Add a block below"],
  ["Ctrl+E", "Read-only view on or off"],
  ["Ctrl+S", "Save now (saving is automatic)"],
  ["Ctrl+Shift+S", "Save a copy as text, Markdown or HTML"],
  ["Ctrl+Shift+F", "Search all notes"],
  ["Ctrl+,", "Settings (save folder)"],
  ["Ctrl+Z / Ctrl+Y", "Undo / redo"],
];

const TYPING: [string, string][] = [
  ["- or * then space", "Bullet"],
  ["1. then space", "Numbered item"],
  ["# to ###### then space", "Heading 1 to 6"],
  ["--- then Enter", "Divider"],
];

export function createShortcuts() {
  const list = (rows: [string, string][]) => el("dl", { className: "keys" },
    ...rows.flatMap(([keys, what]) => [el("dt", {}, keys), el("dd", {}, what)]));
  const dom = modal("Keyboard shortcuts",
    list(SHORTCUTS),
    el("h3", {}, "Typing in Notes"),
    list(TYPING));
  return { open: () => dom.showModal() };
}

/**
 * `prepare` saves any unsaved text and says whether it is safe to switch folders.
 * `changed` reloads the app from the new folder.
 */
export function createSettings(prepare: () => Promise<boolean>, changed: () => Promise<void>) {
  const path = el("p", { className: "path" });
  const message = el("p", { className: "message" });
  message.setAttribute("role", "status");
  let busy = false;

  const choose = textButton("Choose folder…", () => void change(folders.choose));
  choose.autofocus = true;
  const reset = textButton("Use default", () => void change(folders.useDefault));

  function show(folder: Folder) {
    path.textContent = folder.path;
    choose.disabled = folder.locked;
    reset.disabled = folder.locked || folder.is_default;
  }

  async function change(pick: () => Promise<Folder | null>) {
    if (busy) return;
    busy = true;
    message.textContent = "";
    try {
      if (!(await prepare())) {
        message.textContent = "The current note is not saved yet, so the folder was not changed.";
        return;
      }
      const folder = await pick();
      if (!folder) return;
      show(folder);
      await changed();
      message.textContent = "Folder changed.";
    } catch (error) {
      message.textContent = String(error);
    } finally {
      busy = false;
    }
  }

  const dom = modal("Settings",
    el("h3", {}, "Save folder"),
    path,
    el("div", { className: "row" }, choose, reset),
    el("p", { className: "note" }, "Notes already saved stay where they are. Nothing is moved or deleted."),
    message);

  return {
    async open() {
      if (dom.open) return;
      message.textContent = "";
      show(await folders.current());
      dom.showModal();
    },
  };
}
