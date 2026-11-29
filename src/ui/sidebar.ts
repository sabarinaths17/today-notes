/** The collapsible folder tree and search. */
import { plainText } from "../editor/syntax";
import { MODES, buildTree, parsePath } from "../lib/files";
import { store } from "../lib/platform";
import { el, icon } from "./dom";

export function createSidebar(
  open: (path: string) => void,
  today: () => string[],
  actions: { label: string; title: string; run: () => void }[],
) {
  const search = el("input", { type: "search", placeholder: "Search all notes", className: "search" });
  search.setAttribute("aria-label", "Search all notes");
  const body = el("nav", { className: "tree" });
  const bar = el("div", { className: "actions" }, ...actions.map(({ label, title, run }) => {
    const button = el("button", { type: "button", className: "action", title }, label);
    button.addEventListener("click", run);
    return button;
  }));
  const dom = el("aside", { className: "sidebar" }, search, body, bar);

  // Folders the user has toggled; others follow the default (open if they hold the current file).
  const toggled = new Map<string, boolean>();
  let paths: string[] = [];
  let current = "";
  let searchRun = 0;

  function folder(key: string, name: string, byDefault: boolean, children: () => Node[]): HTMLElement {
    const expanded = toggled.get(key) ?? byDefault;
    const button = el("button", { type: "button", className: "folder" }, icon("chevron"), name);
    button.setAttribute("aria-expanded", String(expanded));
    button.addEventListener("click", () => {
      toggled.set(key, !expanded);
      render();
    });
    return el("div", {}, button,
      ...(expanded ? [el("div", { className: "children" }, ...children())] : []));
  }

  function fileButton(path: string, ...label: (Node | string)[]) {
    const button = el("button", { type: "button", className: "file" }, ...label);
    if (path === current) button.setAttribute("aria-current", "page");
    if (today().includes(path)) button.classList.add("today");
    button.addEventListener("click", () => open(path));
    return button;
  }

  function render() {
    if (search.value.trim()) return void runSearch();
    const tree = buildTree(paths);
    const here = parsePath(current);
    body.replaceChildren(...MODES.map((mode) => {
      const inMode = here?.mode === mode;
      return folder(mode, mode, inMode, () => tree[mode].length
        ? tree[mode].map(({ year, months }) => {
            const inYear = inMode && here.year === year;
            return folder(`${mode}/${year}`, year, inYear, () => months.map(({ month, files }) =>
              folder(`${mode}/${year}/${month}`, month, inYear && here.month === month, () =>
                files.map((f) => fileButton(f.path, f.name)))));
          })
        : [el("p", { className: "empty" }, "No files yet")]);
    }));
  }

  async function runSearch() {
    const run = ++searchRun;
    const hits = await store.search(search.value);
    if (run !== searchRun || !search.value.trim()) return;
    hits.sort((a, b) => parsePath(b.path)!.date.getTime() - parsePath(a.path)!.date.getTime());
    body.replaceChildren(...(hits.length
      ? hits.map((hit) => {
          const file = parsePath(hit.path)!;
          const button = fileButton(hit.path,
            el("strong", {}, `${file.name} · ${file.mode}`),
            el("span", {}, file.mode === "Notes" ? plainText(hit.line) : hit.line));
          button.classList.add("hit");
          return button;
        })
      : [el("p", { className: "empty" }, "No matches")]));
  }

  let wait: ReturnType<typeof setTimeout>;
  search.addEventListener("input", () => {
    clearTimeout(wait);
    wait = setTimeout(render, 150);
  });

  return {
    dom,
    search,
    async refresh(path: string) {
      if (path !== current) {
        // Make sure the folders holding the newly opened file are visible.
        const parts = path.split("/");
        for (let i = 1; i < parts.length; i++) toggled.delete(parts.slice(0, i).join("/"));
        current = path;
      }
      paths = await store.list();
      render();
    },
  };
}
