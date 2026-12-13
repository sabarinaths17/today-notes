/** The small windows: "Save as", Settings and the shortcut list. */
import { normalizeUrl } from "../editor/syntax";
import { ROOT } from "../lib/drive";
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
  ["Ctrl+K", "Link: select text first, or paste an address over it"],
  ["Ctrl+click", "Open a link while editing (a click opens it in read-only view)"],
  ["Ctrl+L", "Checkbox on this line"],
  ["Ctrl+.", "Bullet on this line"],
  ["Tab / Shift+Tab", "Indent / outdent a list item"],
  ["Ctrl+Enter", "Add a block below"],
  ["Ctrl+Tab / Ctrl+Shift+Tab", "Next / previous tab: hold Ctrl to choose, let go to open"],
  ["Ctrl+W", "Close the tab (the file is kept)"],
  ["Ctrl+Shift+T", "Reopen the last closed tab"],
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

/** Asks for an address. `apply` gets the cleaned-up address. */
export function createLink(apply: (url: string) => void) {
  const input = el("input", { type: "text", className: "search", placeholder: "https://example.com", autocomplete: "off", spellcheck: false });
  input.setAttribute("aria-label", "Web or mail address");
  const message = el("p", { className: "message" });
  message.setAttribute("role", "status");
  const add = el("button", { type: "submit", className: "action" }, "Add link");
  const form = el("form", { className: "row" }, input, add);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const url = normalizeUrl(input.value);
    if (!url) {
      message.textContent = "Enter a web address such as https://example.com, or an email address.";
      return;
    }
    dom.close();
    apply(url);
  });
  const dom = modal("Add link", form,
    el("p", { className: "note" }, "Select text first to use it as the link text."), message);
  return {
    open() {
      input.value = "";
      message.textContent = "";
      dom.showModal();
      input.focus();
    },
  };
}

export interface DriveStatus {
  running: boolean;
  error: string;
  account: string;
  at: string;
}

/** The phone's Google Drive window: whose Drive, which folder and when it last synced. */
export function createDriveWindow(status: () => DriveStatus, sync: () => void, switchAccount: () => void) {
  const account = el("p", { className: "path" });
  const when = el("p", { className: "note" });
  const message = el("p", { className: "message" });
  message.setAttribute("role", "status");
  const now = textButton("Sync now", () => {
    sync();
    show();
  });
  now.autofocus = true;
  const other = textButton("Switch account", switchAccount);

  function show() {
    const s = status();
    account.textContent = s.account || "Not signed in";
    when.textContent = s.running ? "Syncing…"
      : s.at ? `Last synced ${new Date(s.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}`
      : "Not synced yet";
    message.textContent = s.running ? "" : s.error;
    now.disabled = other.disabled = s.running;
  }

  const dom = modal("Google Drive",
    el("h3", {}, "Account"),
    account,
    el("h3", {}, "Folder in Drive"),
    el("p", { className: "path" }, `My Drive › ${ROOT}`),
    el("div", { className: "row" }, now, other),
    el("p", { className: "note" }, "Switching copies the notes on this phone into the other account. Nothing is deleted."),
    when,
    message);

  return {
    open() {
      show();
      if (!dom.open) dom.showModal();
    },
    refresh: show,
  };
}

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
