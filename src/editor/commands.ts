/** Keyboard behaviour for Notes mode, following Obsidian. */
import { EditorSelection, Line, StateCommand, findClusterBreak } from "@codemirror/state";
import { hiddenPrefix } from "./rules";
import { FormatType, LineInfo, Span, isList, normalizeUrl, parseInline, parseLine } from "./syntax";

type Target = Parameters<StateCommand>[0];

function edit(
  { state, dispatch }: Target,
  userEvent: string,
  from: number,
  to: number,
  insert = "",
  cursor = from + insert.length,
): true {
  dispatch(state.update({
    changes: { from, to, insert }, selection: { anchor: cursor },
    userEvent, scrollIntoView: true,
  }));
  return true;
}

/** The element on a line, treating a "---" still being typed as plain text. */
function elementAt(state: Target["state"], line: Line): LineInfo {
  const info = parseLine(line.text);
  return hiddenPrefix(state, line.from, line.text) ? info : { ...info, kind: "text", prefix: 0 };
}

export const enter: StateCommand = (target) => {
  const { state } = target;
  const { from, to, head, empty } = state.selection.main;
  if (!empty) return edit(target, "input", from, to, "\n");
  const line = state.doc.lineAt(head);
  const info = elementAt(state, line);
  const contentStart = line.from + info.prefix;

  if (isList(info.kind)) {
    if (line.length === info.prefix) {
      if (info.depth > 0) return outdent(target);
      return edit(target, "delete", line.from, line.to);
    }
    const marker = info.kind === "task" ? `${info.bullet} [ ] `
      : info.kind === "number" ? `${info.num + 1}. `
      : `${info.bullet} `;
    return edit(target, "input", head, head, "\n" + info.indent + marker);
  }
  if (info.kind === "heading" && head === contentStart && line.to > contentStart) {
    return edit(target, "input", line.from, line.from, "\n", head + 1);
  }
  if (info.kind === "text") {
    const indent = /^[\t ]*/.exec(line.text.slice(0, head - line.from))![0];
    return edit(target, "input", head, head, "\n" + indent);
  }
  return edit(target, "input", head, head, "\n");
};

/** Deletes the character [a, b), or its whole formatting span if it was the only one. */
function deleteInSpan(target: Target, line: Line, spans: Span[], a: number, b: number): true {
  let from = a;
  let to = b;
  // Innermost first, so that emptying nested formatting removes every layer.
  for (const s of [...spans].sort((x, y) => y.from - x.from)) {
    if (line.from + s.contentFrom === from && line.from + s.contentTo === to) {
      from = line.from + s.from;
      to = line.from + s.to;
    }
  }
  return edit(target, "delete", from, to);
}

export const backspace: StateCommand = (target) => {
  const { state } = target;
  const { head, empty } = state.selection.main;
  if (!empty) return false;
  const line = state.doc.lineAt(head);
  const info = elementAt(state, line);
  if (info.kind === "divider") return edit(target, "delete", line.from, line.to);

  // Step over hidden formatting markers to the visible character before the cursor.
  const spans = parseInline(line.text);
  let pos = head - line.from;
  for (let again = true; again; ) {
    again = false;
    for (const s of spans) {
      if (pos === s.to) { pos = s.contentTo; again = true; }
      else if (pos === s.contentFrom) { pos = s.from; again = true; }
    }
  }

  if (info.prefix && pos <= info.prefix) {
    // First press on an element removes the element and keeps the text.
    return edit(target, "delete", line.from + info.indent.length, line.from + info.prefix);
  }
  if (pos === 0) {
    if (line.number === 1) return head > line.from;
    const previous = state.doc.line(line.number - 1);
    if (elementAt(state, previous).kind === "divider") {
      return line.length === 0
        ? edit(target, "delete", previous.to, line.from)
        : edit(target, "delete", previous.from, line.from);
    }
    return edit(target, "delete", previous.to, line.from);
  }
  if (!spans.length) return false;
  const start = findClusterBreak(line.text, pos, false);
  return deleteInSpan(target, line, spans, line.from + start, line.from + pos);
};

export const deleteForward: StateCommand = (target) => {
  const { state } = target;
  const { head, empty } = state.selection.main;
  if (!empty) return false;
  const line = state.doc.lineAt(head);
  const spans = parseInline(line.text);
  let pos = head - line.from;
  for (let again = true; again; ) {
    again = false;
    for (const s of spans) {
      if (pos === s.from) { pos = s.contentFrom; again = true; }
      else if (pos === s.contentTo) { pos = s.to; again = true; }
    }
  }
  if (pos < line.length) {
    if (!spans.length) return false;
    const end = findClusterBreak(line.text, pos, true);
    return deleteInSpan(target, line, spans, line.from + pos, line.from + end);
  }
  if (line.number === state.doc.lines) return true;
  const next = state.doc.line(line.number + 1);
  if (elementAt(state, line).kind === "divider") {
    return next.length === 0
      ? edit(target, "delete", line.to, next.to, "", line.to)
      : edit(target, "delete", line.from, next.from);
  }
  const nextInfo = elementAt(state, next);
  if (nextInfo.kind === "divider") {
    return line.length === 0
      ? edit(target, "delete", line.from, next.from)
      : edit(target, "delete", line.to, next.to, "", line.to);
  }
  return edit(target, "delete", line.to, next.from + nextInfo.prefix, "", head);
};

function selectedLines({ state }: Target): Line[] {
  const lines = new Map<number, Line>();
  for (const range of state.selection.ranges) {
    const first = state.doc.lineAt(range.from).number;
    let last = state.doc.lineAt(range.to).number;
    // A selection ending at the very start of a line does not include that line.
    if (last > first && state.doc.line(last).from === range.to) last--;
    for (let n = first; n <= last; n++) lines.set(n, state.doc.line(n));
  }
  return [...lines.values()];
}

function changeLines(target: Target, userEvent: string, changes: { from: number; to?: number; insert?: string }[]): true {
  if (changes.length) {
    const { state, dispatch } = target;
    const set = state.changes(changes);
    dispatch(state.update({
      changes: set, selection: state.selection.map(set, 1), userEvent, scrollIntoView: true,
    }));
  }
  return true;
}

export const indent: StateCommand = (target) => {
  const { state } = target;
  const { empty, from } = state.selection.main;
  if (empty && elementAt(state, state.doc.lineAt(from)).kind === "text") {
    return edit(target, "input", from, from, "\t");
  }
  const lines = selectedLines(target).filter((line) => {
    const kind = elementAt(state, line).kind;
    return kind !== "heading" && kind !== "divider";
  });
  return changeLines(target, "input.indent", lines.map((l) => ({ from: l.from, insert: "\t" })));
};

export const outdent: StateCommand = (target) => {
  const changes = selectedLines(target).flatMap((line) => {
    const step = /^(\t| {1,4})/.exec(line.text);
    return step ? [{ from: line.from, to: line.from + step[0].length }] : [];
  });
  return changeLines(target, "delete.dedent", changes);
};

/**
 * Turns plain lines into list items, and switches bullets and checkboxes into each other.
 * Numbers, headings and dividers are left as they are.
 */
const makeElement = (kind: "task" | "bullet"): StateCommand => (target) => {
  const lines = selectedLines(target);
  const changes = lines.flatMap((line): { from: number; to?: number; insert?: string }[] => {
    const info = elementAt(target.state, line);
    const at = line.from + info.indent.length;
    if (info.kind === "text") {
      if (lines.length > 1 && !line.text.trim()) return [];
      const start = line.from + /^[	 ]*/.exec(line.text)![0].length;
      return [{ from: start, insert: kind === "task" ? "- [ ] " : "- " }];
    }
    // "- " becomes "- [ ] ", and "- [x] " becomes "- ".
    if (kind === "task" && info.kind === "bullet") return [{ from: at + 2, insert: "[ ] " }];
    if (kind === "bullet" && info.kind === "task") return [{ from: at + 2, to: line.from + info.prefix }];
    return [];
  });
  return changeLines(target, "input", changes);
};

export const makeTask = makeElement("task");
export const makeBullet = makeElement("bullet");

const MARKERS: Record<FormatType, [string, string]> = {
  bold: ["**", "**"],
  italic: ["*", "*"],
  strike: ["~~", "~~"],
  underline: ["<u>", "</u>"],
};

/** Toggles formatting on the selection, or on the word at the cursor. */
export const format = (type: FormatType): StateCommand => (target) => {
  const { state, dispatch } = target;
  let { from, to } = state.selection.main;
  if (from === to) {
    const word = state.wordAt(from);
    if (!word) return true;
    ({ from, to } = word);
  }
  const removals: { from: number; to: number }[] = [];
  const additions: { from: number; insert: string }[] = [];
  for (let n = state.doc.lineAt(from).number; n <= state.doc.lineAt(to).number; n++) {
    const line = state.doc.line(n);
    const info = elementAt(state, line);
    if (info.kind === "divider") continue;
    let a = Math.max(from, line.from + info.prefix) - line.from;
    let b = Math.min(to, line.to) - line.from;
    while (a < b && /\s/.test(line.text[a])) a++;
    while (b > a && /\s/.test(line.text[b - 1])) b--;
    if (a >= b) continue;
    const existing = parseInline(line.text).find(
      (s) => s.type === type && s.from <= a && s.to >= b,
    );
    if (existing) {
      removals.push(
        { from: line.from + existing.from, to: line.from + existing.contentFrom },
        { from: line.from + existing.contentTo, to: line.from + existing.to },
      );
    } else {
      let [open, close] = MARKERS[type];
      if (type === "italic" && (line.text[a - 1] === "*" || line.text[a] === "*")) open = close = "_";
      additions.push({ from: line.from + a, insert: open }, { from: line.from + b, insert: close });
    }
  }
  // If any part still needs formatting, apply it; otherwise remove it.
  const changes = state.changes(additions.length ? additions : removals);
  if (changes.empty) return true;
  dispatch(state.update({
    changes,
    selection: EditorSelection.single(changes.mapPos(from, 1), changes.mapPos(to, -1)),
    userEvent: "input.format",
  }));
  return true;
};

/**
 * Turns the selection, or the word at the cursor, into a link to the address. Inside an
 * existing link it changes where that link goes. With no text to use, the address
 * becomes the text. Returns false when the address is not a web or mail address.
 */
export const link = (address: string): StateCommand => (target) => {
  const url = normalizeUrl(address);
  if (!url) return false;
  const { state } = target;
  let { from, to } = state.selection.main;
  const line = state.doc.lineAt(from);
  if (to > line.to) return false;
  const existing = parseInline(line.text).find(
    (s) => s.type === "link" && s.from <= from - line.from && s.to >= to - line.from,
  );
  if (existing) return edit(target, "input.link", line.from + existing.contentTo + 2, line.from + existing.to - 1, url);
  if (from === to) {
    const word = state.wordAt(from);
    if (word && word.to <= line.to) ({ from, to } = word);
  }
  // A list marker or heading mark is not part of the text, so it stays outside the link.
  from = Math.max(from, line.from + elementAt(state, line).prefix);
  to = Math.max(to, from);
  const text = state.sliceDoc(from, to).trim() || url;
  const insert = `[${text.replace(/[\][]/g, "")}](${url})`;
  return edit(target, "input.link", from, to, insert);
};
