/**
 * The open tabs, shown two ways: a strip above the page when there is room, and
 * a count button with a list when there is not. Ctrl+Tab shows the same list.
 */
import { dayName, parsePath } from "../lib/files";
import { stepTab } from "../lib/tabs";
import { el, iconButton } from "./dom";

export function createTabs(select: (path: string) => void, close: (path: string) => void) {
  const strip = el("nav", { className: "tabstrip" });
  strip.setAttribute("aria-label", "Open tabs");
  const list = el("div", { className: "tablist" });
  list.setAttribute("aria-label", "Open tabs");
  const count = el("span", { className: "count" });
  const button = el("button", { type: "button", className: "icon tabcount", title: "Open tabs (Ctrl+Tab)" }, count);
  button.setAttribute("aria-expanded", "false");

  let paths: string[] = [];
  let current = "";
  /** The tab Ctrl+Tab has reached, while Ctrl is still held. */
  let marked: string | null = null;

  function item(path: string) {
    const file = parsePath(path)!;
    const day = file.name === dayName(new Date()) ? "Today" : file.name;
    const pick = el("button", { type: "button", className: "pick", title: `${file.mode} ${file.name}` },
      el("span", { className: "mode" }, file.mode), el("span", {}, day));
    pick.addEventListener("click", () => {
      hide();
      select(path);
    });
    const shut = iconButton("close", `Close ${file.mode} ${file.name} (Ctrl+W)`, () => close(path));
    shut.classList.add("shut");
    const root = el("div", { className: "tabitem" }, pick, shut);
    if (path === current) pick.setAttribute("aria-current", "page");
    root.classList.toggle("active", path === (marked ?? current));
    // A middle click closes, as in a browser.
    root.addEventListener("auxclick", (e) => {
      if (e.button === 1) close(path);
    });
    root.addEventListener("mousedown", (e) => {
      if (e.button === 1) e.preventDefault();
    });
    return root;
  }

  function draw() {
    count.textContent = String(paths.length);
    button.setAttribute("aria-label", `Open tabs: ${paths.length}`);
    strip.replaceChildren(...paths.map(item));
    if (list.classList.contains("open")) list.replaceChildren(...paths.map(item));
    for (const node of [strip, list]) node.querySelector(".active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function show(centred: boolean) {
    list.classList.add("open");
    list.classList.toggle("switching", centred);
    button.setAttribute("aria-expanded", String(!centred));
    draw();
  }

  function hide() {
    marked = null;
    list.classList.remove("open", "switching");
    list.replaceChildren();
    button.setAttribute("aria-expanded", "false");
  }

  button.addEventListener("click", () => {
    if (list.classList.contains("open")) hide();
    else show(false);
  });
  addEventListener("pointerdown", (e) => {
    if (!list.contains(e.target as Node) && !button.contains(e.target as Node)) hide();
  });

  return {
    strip,
    button,
    list,
    get isOpen() {
      return list.classList.contains("open");
    },
    get switching() {
      return marked !== null;
    },
    render(next: string[], shown: string) {
      paths = next;
      current = shown;
      if (marked !== null && !paths.includes(marked)) marked = current;
      draw();
    },
    /** One Ctrl+Tab (by 1) or Ctrl+Shift+Tab (by -1). */
    step(by: number) {
      if (paths.length < 2) return;
      marked = stepTab(paths, marked ?? current, by);
      show(true);
    },
    /** Ctrl was let go: show the tab that was reached. */
    commit() {
      const path = marked;
      hide();
      draw();
      if (path && path !== current) select(path);
    },
    cancel() {
      hide();
      draw();
    },
  };
}
