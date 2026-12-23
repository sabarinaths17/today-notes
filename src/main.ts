import { format, indent, link, makeBullet, makeTask, outdent } from "./editor/commands";
import { backUp, createDriveSync } from "./lib/drive-sync";
import { Format, exportNote } from "./lib/export";
import { MODES, Mode, notePath, parsePath } from "./lib/files";
import { onPhone } from "./lib/phone";
import type { EditorView } from "@codemirror/view";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { appWindow, saveAs, store } from "./lib/platform";
import { createSaver } from "./lib/saver";
import { addTab, closeTab, parseTabs, restoreTabs } from "./lib/tabs";
import { createDriveWindow, createLink, createSaveAs, createSettings, createShortcuts } from "./ui/dialogs";
import { el, icon, iconButton } from "./ui/dom";
import { Page } from "./ui/page";
import { createSidebar } from "./ui/sidebar";
import { createTabs } from "./ui/tabs";
import "./styles.css";

const WIDE = matchMedia("(min-width: 720px)");

let page: Page | null = null;
let current = "";
let today = notePath("Notes", new Date());

// ---------- Saving ----------

const status = el("span", { className: "status" });
status.setAttribute("role", "status");
const saver = createSaver(store.write, (error) => {
  status.textContent = error ? "Not saved, retrying" : "";
  status.title = error ?? "";
});

// ---------- Opening files ----------

const title = el("h1");
const subtitle = el("small");
const main = el("main");

const todayPaths = () => MODES.map((mode) => notePath(mode, new Date()));
const sidebar = createSidebar(
  (path) => {
    void open(path);
    if (!WIDE.matches) setSidebar(false);
  },
  todayPaths,
  [
    { label: "Save as…", title: "Save a copy (Ctrl+Shift+S)", run: () => openSaveAs() },
    { label: "Settings", title: "Settings (Ctrl+,)", run: () => void settings.open() },
    ...(onPhone
      ? [{ label: "Drive sync", title: "Google Drive sync", run: () => openDrive() }]
      : []),
  ],
);

let opening: Promise<void> = Promise.resolve();

/** Opens a file, creating it if needed. Calls run one after another. */
function open(path: string): Promise<void> {
  return (opening = opening.then(() => load(path)));
}

// ---------- Tabs ----------

let openTabs: string[] = [];
const closedTabs: string[] = [];
/** How far down each tab was scrolled, so switching back keeps the place. */
const scrolls = new Map<string, number>();
const tabs = createTabs((path) => void open(path), (path) => void shut(path));

function showTabs() {
  setting.set("tabs", JSON.stringify(openTabs));
  tabs.render(openTabs, current);
}

/** Closes a tab (the one on screen if none is named). The file itself is kept. */
function shut(path?: string): Promise<void> {
  return (opening = opening.then(async () => {
    const target = path ?? current;
    if (!openTabs.includes(target)) return;
    if (target === current && !(await saver.flush())) return;
    const { tabs: left, next } = closeTab(openTabs, target);
    const home = notePath("Notes", new Date());
    // The last tab is today's note: there is nothing to go to.
    if (!left.length && target === home) return;
    openTabs = left;
    closedTabs.push(target);
    showTabs();
    if (target === current) await load(next ?? home);
  }));
}

function reopen() {
  let path = closedTabs.pop();
  while (path && openTabs.includes(path)) path = closedTabs.pop();
  if (path) void open(path);
}

/** Drops tabs whose files are gone. Today's note must already be open. */
async function pruneTabs() {
  try {
    openTabs = restoreTabs(openTabs, await store.list(), notePath("Notes", new Date()));
  } catch {
    // The folder cannot be listed, so the tabs are left as they are.
    return;
  }
  showTabs();
}

/** Puts a file's text on screen in place of what was there. */
function show(path: string, text: string) {
  page?.destroy();
  page = new Page(parsePath(path)!.mode, text, (next) => {
    saver.queue(path, next);
    driveSync.soon();
  });
  page.setReadOnly(readOnly);
  main.replaceChildren(page.dom);
}

async function load(path: string) {
  if (page && path === current) return page.focus();
  // Never leave a page whose text is not yet safely on disk.
  if (!(await saver.flush())) return;
  const file = parsePath(path)!;
  try {
    let text = await store.read(path);
    if (text === null) await store.write(path, (text = ""));
    if (page) scrolls.set(current, main.scrollTop);
    current = path;
    show(path, text);
    openTabs = addTab(openTabs, path);
    showTabs();
    app.dataset.mode = file.mode;
    title.textContent = file.name;
    subtitle.textContent = path === notePath(file.mode, new Date())
      ? "Today"
      : file.date.toLocaleDateString("en-GB", { weekday: "long" });
    for (const button of modeButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.mode === file.mode));
    }
    page!.focus();
    const scrolled = scrolls.get(path);
    // After the editor's own scrolling to the cursor.
    if (scrolled !== undefined) requestAnimationFrame(() => requestAnimationFrame(() => (main.scrollTop = scrolled)));
    await sidebar.refresh(path);
  } catch (error) {
    // The file is left untouched if it cannot be read.
    status.textContent = "Could not open the file";
    status.title = String(error);
  }
}

const openToday = (mode: Mode) => open(notePath(mode, new Date()));

// ---------- Google Drive sync (phone only) ----------

const driveSync = createDriveSync(
  {
    list: store.list,
    // The open file is saved first, so sync sees what is on screen.
    read: async (path) => {
      if (path === current && !(await saver.flush())) throw new Error("Not saved yet");
      return store.read(path);
    },
    write: async (path, content) => {
      const open = path === current;
      // Typed since the file was read: leave it for the next run.
      if (open && saver.dirty) throw new Error("Still typing");
      const before = await store.read(path);
      if (before) backUp(path, before);
      if (open) {
        const typing = main.contains(document.activeElement);
        show(path, content);
        if (typing) page!.focus();
      }
      await store.write(path, content);
    },
  },
  (report, error) => {
    driveWindow.refresh();
    if (error) return announce("Sync failed", error);
    const failed = report!.failed;
    if (failed.length) announce("Sync incomplete", failed.map((f) => `${f.path}: ${f.error}`).join("\n"));
    else announce("Synced");
    if (current) void sidebar.refresh(current);
  },
);

const driveWindow = createDriveWindow(
  () => driveSync.status(),
  () => void driveSync.run(true),
  () => void driveSync.switchAccount(),
);

function openDrive() {
  if (!WIDE.matches) setSidebar(false);
  driveWindow.open();
}

// ---------- Save as and settings ----------

let notice: ReturnType<typeof setTimeout>;
function announce(text: string, detail = "") {
  clearTimeout(notice);
  status.textContent = text;
  status.title = detail;
  notice = setTimeout(() => {
    if (status.textContent === text) status.textContent = status.title = "";
  }, 4000);
}

async function saveCopy(format: Format) {
  const file = parsePath(current);
  if (!page || !file) return;
  try {
    const content = await exportNote(file.mode, file.name, page.text, format);
    const saved = await saveAs(file.name, format, content);
    if (saved) announce("Copy saved", saved);
  } catch (error) {
    announce("Could not save the copy", String(error));
  }
  page?.focus();
}
const saveAsDialog = createSaveAs((format) => void saveCopy(format));
function openSaveAs() {
  if (page) saveAsDialog.open();
}

/** Drops the page from the old folder and opens today's note in the new one. */
function reload(): Promise<void> {
  const mode = parsePath(current)?.mode ?? "Notes";
  opening = opening.then(() => {
    page?.destroy();
    page = null;
    current = "";
    status.textContent = status.title = "";
    closedTabs.length = 0;
    scrolls.clear();
  });
  return openToday(mode).then(pruneTabs);
}
const settings = createSettings(() => saver.flush(), reload);

/** After midnight, someone on yesterday's "today" moves to the new day. */
function checkDay() {
  const now = notePath("Notes", new Date());
  if (now === today) return;
  const old = today;
  today = now;
  const file = parsePath(current);
  const oldDate = parsePath(old)!.date;
  if (file && file.date.getTime() === oldDate.getTime()) void openToday(file.mode);
  else if (current) void sidebar.refresh(current);
}
addEventListener("focus", checkDay);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) void saver.flush();
  else {
    checkDay();
    void driveSync.run();
  }
});
let lastInput = Date.now();
for (const type of ["keydown", "pointerdown"]) {
  addEventListener(type, () => {
    // Also covers a window that stayed focused overnight.
    if (Date.now() - lastInput > 5 * 60_000) checkDay();
    lastInput = Date.now();
  }, { capture: true });
}

// ---------- Settings ----------

const setting = {
  get: (key: string) => localStorage.getItem(`setting:${key}`),
  set: (key: string, value: string) => localStorage.setItem(`setting:${key}`, value),
};

const systemDark = matchMedia("(prefers-color-scheme: dark)");
/** Sets a button's icon and text together. The text only shows inside the narrow-width menu. */
function setButton(button: HTMLElement, name: Parameters<typeof icon>[0], label: string) {
  button.replaceChildren(icon(name), el("span", { className: "label" }, label));
  button.title = label;
  button.setAttribute("aria-label", label);
}
const themeButton = iconButton("moon", "Dark theme", () => {
  setting.set("theme", document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  applyTheme();
});
function applyTheme() {
  const theme = setting.get("theme") ?? (systemDark.matches ? "dark" : "light");
  document.documentElement.dataset.theme = theme;
  setButton(themeButton, theme === "dark" ? "sun" : "moon", theme === "dark" ? "Light theme" : "Dark theme");
}
systemDark.addEventListener("change", applyTheme);

let pinned = setting.get("pinned") === "true";
const pinButton = iconButton("pin", "Keep on top", () => {
  pinned = !pinned;
  setting.set("pinned", String(pinned));
  applyPin();
});
function applyPin() {
  setButton(pinButton, "pin", "Keep on top");
  pinButton.setAttribute("aria-pressed", String(pinned));
  void appWindow?.setAlwaysOnTop(pinned);
}

// ---------- Views ----------

function setSidebar(show: boolean) {
  app.classList.toggle("sidebar-open", show);
  menuButton.setAttribute("aria-expanded", String(show));
  sidebar.dom.inert = !show;
}
const menuButton = iconButton("menu", "Show or hide the file list", () =>
  setSidebar(!app.classList.contains("sidebar-open")));

let full = false;
const viewButton = iconButton("expand", "Full-screen view", async () => {
  if (appWindow) await appWindow.toggleMaximize();
  else showView(!full);
});
setButton(viewButton, "expand", "Full-screen view");
function showView(next: boolean) {
  full = next;
  setButton(viewButton, full ? "shrink" : "expand", full ? "Condensed view" : "Full-screen view");
  app.classList.toggle("full", full);
  setSidebar(full);
}
// Follows the window, however it was maximised (button, double-click or Windows snap).
async function syncView() {
  const maximized = await appWindow!.isMaximized();
  if (maximized !== full) showView(maximized);
}

// The size the window opens at, and the one the compact button returns to.
const COMPACT = new LogicalSize(380, 480);
const compactButton = iconButton("compact", "Compact size", async () => {
  closeQuick();
  if (!appWindow) return;
  await appWindow.unmaximize();
  await appWindow.setSize(COMPACT);
});

const shortcuts = createShortcuts();
const infoButton = iconButton("info", "Keyboard shortcuts", () => shortcuts.open());
setButton(infoButton, "info", "Keyboard shortcuts");
setButton(compactButton, "compact", "Compact size");

// The controls sit in the title bar when it is wide and fold into this menu when it is narrow.
const quick = el("div", { className: "quick", id: "quick" },
  pinButton, themeButton, ...(appWindow ? [compactButton] : [viewButton]), infoButton);
const moreButton = iconButton("controls", "Pin, theme, size and shortcuts", () => {
  const open = !quick.classList.contains("open");
  quick.classList.toggle("open", open);
  moreButton.setAttribute("aria-expanded", String(open));
});
moreButton.classList.add("more");
moreButton.setAttribute("aria-expanded", "false");
moreButton.setAttribute("aria-controls", "quick");
function closeQuick() {
  quick.classList.remove("open");
  moreButton.setAttribute("aria-expanded", "false");
}
// Choosing something, clicking elsewhere or pressing Escape closes the menu.
quick.addEventListener("click", (e) => {
  if ((e.target as Element).closest("button")) closeQuick();
});
addEventListener("pointerdown", (e) => {
  if (!quick.contains(e.target as Node) && !moreButton.contains(e.target as Node)) closeQuick();
});
WIDE.addEventListener("change", closeQuick);

// Reading view: nothing can be typed, like Obsidian's. Not remembered between launches.
let readOnly = false;
const readButton = iconButton("book", "Read-only view (Ctrl+E)", () => setReadOnly(!readOnly));
function setReadOnly(on: boolean) {
  readOnly = on;
  app.classList.toggle("reading", on);
  const label = on ? "Edit (Ctrl+E)" : "Read-only view (Ctrl+E)";
  readButton.replaceChildren(icon(on ? "pencil" : "book"));
  readButton.title = label;
  readButton.setAttribute("aria-label", label);
  readButton.setAttribute("aria-pressed", String(on));
  page?.setReadOnly(on);
  if (!on) page?.focus();
}

// ---------- Layout ----------

const header = el("header", { className: "titlebar" },
  menuButton,
  el("div", { className: "title" }, title, subtitle),
  tabs.button, quick,
  // In the app the full-screen button stays in the bar however narrow the window is.
  ...(appWindow ? [viewButton] : []), moreButton,
  ...(appWindow
    ? [
        iconButton("minimize", "Minimise", () => void appWindow?.minimize()),
        iconButton("close", "Close", () => void appWindow?.close()),
      ]
    : []),
);
// Dragging the title area moves the window.
for (const node of [header, ...header.querySelectorAll(".title, .title *")]) {
  node.setAttribute("data-tauri-drag-region", "");
}

const modeButtons = MODES.map((mode) => {
  const button = el("button", { type: "button" }, mode);
  button.dataset.mode = mode;
  button.addEventListener("click", () => {
    if (parsePath(current)?.mode !== mode) void openToday(mode);
  });
  return button;
});
const modeSwitch = el("div", { className: "modes" }, ...modeButtons);
modeSwitch.setAttribute("role", "group");
modeSwitch.setAttribute("aria-label", "Mode");

function tool(content: Node | string, label: string, command: typeof makeTask) {
  const button = el("button", { type: "button", className: "icon", title: label }, content);
  button.setAttribute("aria-label", label);
  // Keep the cursor where it is in the editor.
  button.addEventListener("mousedown", (e) => e.preventDefault());
  button.addEventListener("click", () => {
    const view = page?.activeView;
    if (!view) return;
    command(view);
    view.focus();
  });
  return button;
}
// The dialog takes focus, so the editor that was in use is remembered.
let linkTarget: EditorView | null = null;
const linkDialog = createLink((url) => {
  const view = linkTarget;
  if (!view) return;
  link(url)(view);
  view.focus();
});
function askLink() {
  if (readOnly || parsePath(current)?.mode !== "Notes" || !page) return;
  linkTarget = page.activeView;
  linkDialog.open();
}
const linkButton = el("button", { type: "button", className: "icon", title: "Link (Ctrl+K)" }, icon("link"));
linkButton.setAttribute("aria-label", "Link (Ctrl+K)");
linkButton.addEventListener("mousedown", (e) => e.preventDefault());
linkButton.addEventListener("click", askLink);

const tools = el("div", { className: "tools" },
  tool(el("b", {}, "B"), "Bold (Ctrl+B)", format("bold")),
  tool(el("i", {}, "I"), "Italic (Ctrl+I)", format("italic")),
  tool(el("u", {}, "U"), "Underline (Ctrl+U)", format("underline")),
  tool(el("s", {}, "S"), "Strikethrough (Ctrl+T)", format("strike")),
  tool(icon("task"), "Checkbox (Ctrl+L)", makeTask),
  tool(icon("bullet"), "Bullet (Ctrl+.)", makeBullet),
  // Desktop indents with Tab, which a phone keyboard does not have.
  ...(onPhone
    ? [tool(icon("outdent"), "Outdent", outdent), tool(icon("indent"), "Indent", indent)]
    : []),
  linkButton,
);

const app = el("div", { id: "app" },
  header,
  sidebar.dom,
  tabs.strip,
  main,
  el("footer", {}, modeSwitch, status, readButton, tools),
  tabs.list,
);
document.body.append(app);

addEventListener("keydown", (e) => {
  // An open dialog handles its own keys.
  if (document.querySelector("dialog[open]")) {
    if (e.ctrlKey || e.key === "F5") e.preventDefault();
    return;
  }
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "s") {
    e.preventDefault();
    openSaveAs();
  } else if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === "k") {
    e.preventDefault();
    askLink();
  } else if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === "e") {
    e.preventDefault();
    setReadOnly(!readOnly);
  } else if (e.ctrlKey && e.key === ",") {
    e.preventDefault();
    void settings.open();
  } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "f") {
    e.preventDefault();
    setSidebar(true);
    sidebar.search.focus();
  } else if (e.ctrlKey && e.key.toLowerCase() === "s") {
    e.preventDefault();
    void saver.flush();
  } else if (e.key === "Escape" && quick.classList.contains("open")) {
    closeQuick();
  } else if (e.key === "Escape" && !WIDE.matches) {
    setSidebar(false);
  } else if (e.key === "F5" || (e.ctrlKey && ["l", ".", "u", "p", "r"].includes(e.key.toLowerCase()))) {
    // Stops browser shortcuts (print, reload and so on) from firing inside the app.
    e.preventDefault();
  }
});
// Tab keys are taken before the editor sees them.
addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]")) return;
  const key = e.key.toLowerCase();
  if (e.ctrlKey && e.key === "Tab") tabs.step(e.shiftKey ? -1 : 1);
  else if (e.key === "Escape" && tabs.isOpen) tabs.cancel();
  else if (e.ctrlKey && !e.shiftKey && !e.altKey && key === "w") {
    if (!e.repeat) void shut();
  } else if (e.ctrlKey && e.shiftKey && !e.altKey && key === "t") reopen();
  else return;
  e.preventDefault();
  e.stopPropagation();
}, { capture: true });
addEventListener("keyup", (e) => {
  if (e.key === "Control" && tabs.switching) tabs.commit();
});
// Ctrl released in another window is never heard here.
addEventListener("blur", () => {
  if (tabs.switching) tabs.cancel();
});
addEventListener("beforeunload", () => void saver.flush());

applyTheme();
applyPin();
setReadOnly(false);
setSidebar(false);

async function start() {
  // Today's note opens beside whatever was left open last time.
  openTabs = parseTabs(setting.get("tabs"));
  await openToday("Notes");
  await pruneTabs();
  void driveSync.run();
  if (!appWindow) return;
  await appWindow.onResized(() => void syncView());
  await appWindow.onCloseRequested(async (event) => {
    if (await saver.flush()) return;
    // Saving failed: stay open the first time, so the text is not silently lost.
    if (status.dataset.warned) return;
    event.preventDefault();
    status.dataset.warned = "true";
    status.textContent = "Not saved. Close again to quit";
  });
  // A window closed while minimised can be remembered at a sliver of a size
  // (or off screen), so a saved size below the minimum falls back to the default.
  const inner = await appWindow.innerSize();
  const scale = await appWindow.scaleFactor();
  if (inner.width / scale < 320 || inner.height / scale < 360) {
    await appWindow.unmaximize();
    await appWindow.setSize(COMPACT);
    await appWindow.center();
  }
  await syncView();
  await appWindow.show();
  await appWindow.setFocus();
  page?.focus();
}
void start();
