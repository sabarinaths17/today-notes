import { format, makeBullet, makeTask } from "./editor/commands";
import { MODES, Mode, notePath, parsePath } from "./lib/files";
import { appWindow, store } from "./lib/platform";
import { createSaver } from "./lib/saver";
import { el, icon, iconButton } from "./ui/dom";
import { Page } from "./ui/page";
import { createSidebar } from "./ui/sidebar";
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
);

let opening: Promise<void> = Promise.resolve();

/** Opens a file, creating it if needed. Calls run one after another. */
function open(path: string): Promise<void> {
  return (opening = opening.then(() => load(path)));
}

async function load(path: string) {
  if (page && path === current) return page.focus();
  // Never leave a page whose text is not yet safely on disk.
  if (!(await saver.flush())) return;
  const file = parsePath(path)!;
  try {
    let text = await store.read(path);
    if (text === null) await store.write(path, (text = ""));
    page?.destroy();
    current = path;
    page = new Page(file.mode, text, (next) => saver.queue(path, next));
    main.replaceChildren(page.dom);
    app.dataset.mode = file.mode;
    title.textContent = file.name;
    subtitle.textContent = path === notePath(file.mode, new Date())
      ? "Today"
      : file.date.toLocaleDateString("en-GB", { weekday: "long" });
    for (const button of modeButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.mode === file.mode));
    }
    page.focus();
    await sidebar.refresh(path);
  } catch (error) {
    // The file is left untouched if it cannot be read.
    status.textContent = "Could not open the file";
    status.title = String(error);
  }
}

const openToday = (mode: Mode) => open(notePath(mode, new Date()));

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
  else checkDay();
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
const themeButton = iconButton("moon", "Dark theme", () => {
  setting.set("theme", document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  applyTheme();
});
function applyTheme() {
  const theme = setting.get("theme") ?? (systemDark.matches ? "dark" : "light");
  document.documentElement.dataset.theme = theme;
  const label = theme === "dark" ? "Light theme" : "Dark theme";
  themeButton.replaceChildren(icon(theme === "dark" ? "sun" : "moon"));
  themeButton.title = label;
  themeButton.setAttribute("aria-label", label);
}
systemDark.addEventListener("change", applyTheme);

let pinned = setting.get("pinned") === "true";
const pinButton = iconButton("pin", "Keep on top", () => {
  pinned = !pinned;
  setting.set("pinned", String(pinned));
  applyPin();
});
function applyPin() {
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
function showView(next: boolean) {
  full = next;
  const label = full ? "Condensed view" : "Full-screen view";
  viewButton.replaceChildren(icon(full ? "shrink" : "expand"));
  viewButton.title = label;
  viewButton.setAttribute("aria-label", label);
  app.classList.toggle("full", full);
  setSidebar(full);
}
// Follows the window, however it was maximised (button, double-click or Windows snap).
async function syncView() {
  const maximized = await appWindow!.isMaximized();
  if (maximized !== full) showView(maximized);
}

// ---------- Layout ----------

const header = el("header", { className: "titlebar" },
  menuButton,
  el("div", { className: "title" }, title, subtitle),
  pinButton, themeButton, viewButton,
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
const tools = el("div", { className: "tools" },
  tool(el("b", {}, "B"), "Bold (Ctrl+B)", format("bold")),
  tool(el("i", {}, "I"), "Italic (Ctrl+I)", format("italic")),
  tool(el("u", {}, "U"), "Underline (Ctrl+U)", format("underline")),
  tool(el("s", {}, "S"), "Strikethrough (Ctrl+T)", format("strike")),
  tool(icon("task"), "Checkbox (Ctrl+L)", makeTask),
  tool(icon("bullet"), "Bullet (Ctrl+.)", makeBullet),
);

const app = el("div", { id: "app" },
  header,
  sidebar.dom,
  main,
  el("footer", {}, modeSwitch, status, tools),
);
document.body.append(app);

addEventListener("keydown", (e) => {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "f") {
    e.preventDefault();
    setSidebar(true);
    sidebar.search.focus();
  } else if (e.ctrlKey && e.key.toLowerCase() === "s") {
    e.preventDefault();
    void saver.flush();
  } else if (e.key === "Escape" && !WIDE.matches) {
    setSidebar(false);
  } else if (e.key === "F5" || (e.ctrlKey && ["l", ".", "u", "p", "r"].includes(e.key.toLowerCase()))) {
    // Stops browser shortcuts (print, reload and so on) from firing inside the app.
    e.preventDefault();
  }
});
addEventListener("beforeunload", () => void saver.flush());

applyTheme();
applyPin();
setSidebar(false);

async function start() {
  await openToday("Notes");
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
  await syncView();
  await appWindow.show();
  await appWindow.setFocus();
  page?.focus();
}
void start();
