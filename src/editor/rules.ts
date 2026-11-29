/**
 * State-level rules that keep elements permanent: the cursor never enters hidden
 * syntax, edits never leave half of it behind, and numbered lists stay in order.
 */
import {
  ChangeSpec, EditorSelection, EditorState, Extension, MapMode, StateField, Text,
  Transaction, TransactionSpec,
} from "@codemirror/state";
import { isList, parseInline, parseLine } from "./syntax";

/** Start of a "---" line that is still being typed and not yet a divider. */
export const pendingDivider = StateField.define<number | null>({
  create: () => null,
  update(value, tr) {
    let pos = value === null ? null : tr.changes.mapPos(value);
    const head = tr.newSelection.main.head;
    const line = tr.newDoc.lineAt(head);
    if (tr.docChanged && tr.isUserEvent("input.type") && line.text === "---") pos = line.from;
    return pos === line.from && line.text === "---" ? pos : null;
  },
});

/** Length of the syntax currently hidden at the start of a line. */
export function hiddenPrefix(state: EditorState, lineFrom: number, text: string): number {
  const info = parseLine(text);
  if (info.kind === "divider" && state.field(pendingDivider, false) === lineFrom) return 0;
  return info.prefix;
}

const isDividerAt = (state: EditorState, from: number, text: string) =>
  text === "---" && hiddenPrefix(state, from, text) === 3;

/** Typing at the end of a divider starts a new line below it. */
const typeBelowDivider = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || !(tr.isUserEvent("input.type") || tr.isUserEvent("input.paste"))) return tr;
  const changes: { from: number; to: number; text: string }[] = [];
  tr.changes.iterChanges((from, to, _a, _b, ins) => changes.push({ from, to, text: ins.toString() }));
  if (changes.length !== 1) return tr;
  const [{ from, to, text }] = changes;
  const line = tr.startState.doc.lineAt(from);
  if (from !== to || from !== line.to || text.startsWith("\n")) return tr;
  if (!isDividerAt(tr.startState, line.from, line.text)) return tr;
  return {
    changes: { from, insert: "\n" + text },
    selection: { anchor: from + 1 + text.length },
    userEvent: tr.annotation(Transaction.userEvent),
    scrollIntoView: true,
  };
});

/** A deletion never leaves behind half of an element's hidden syntax. */
const noOrphanSyntax = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || !(tr.isUserEvent("delete.selection") || tr.isUserEvent("delete.cut") ||
      tr.isUserEvent("delete.word") || tr.isUserEvent("input"))) return tr;
  const doc = tr.startState.doc;
  const removed: { from: number; to: number }[] = [];
  tr.changes.iterChangedRanges((from, to) => { if (to > from) removed.push({ from, to }); });
  if (!removed.length) return tr;
  const covered = (a: number, b: number) => removed.some((r) => r.from <= a && r.to >= b);
  const extra: { from: number; to: number }[] = [];
  for (const r of removed) {
    const first = doc.lineAt(r.from);
    const last = doc.lineAt(r.to);
    // Joining a following element onto earlier text would expose its syntax.
    const lastPrefix = hiddenPrefix(tr.startState, last.from, last.text);
    if (r.from > first.from && last.number > first.number && lastPrefix && r.to < last.from + lastPrefix) {
      extra.push({ from: r.to, to: last.from + lastPrefix });
    }
    for (const line of first.number === last.number ? [first] : [first, last]) {
      for (const s of parseInline(line.text)) {
        const open = covered(line.from + s.from, line.from + s.contentFrom);
        const close = covered(line.from + s.contentTo, line.from + s.to);
        if (open && !close) extra.push({ from: line.from + s.contentTo, to: line.from + s.to });
        if (close && !open) extra.push({ from: line.from + s.from, to: line.from + s.contentFrom });
      }
    }
  }
  if (!extra.length) return tr;
  const mapped = extra
    .map((e) => ({ from: tr.changes.mapPos(e.from, 1), to: tr.changes.mapPos(e.to, -1) }))
    .filter((e) => e.to > e.from);
  return [tr, { changes: mapped, sequential: true }];
});

/** Numbered lines as {number text position, value}, remembering which start a list. */
function numberedLines(doc: Text) {
  const result: { from: number; len: number; num: number; depth: number; expected: number | null }[] = [];
  const counters = new Map<number, number>();
  for (let i = 1; i <= doc.lines; i++) {
    const line = doc.line(i);
    const info = parseLine(line.text);
    if (!isList(info.kind)) {
      counters.clear();
      continue;
    }
    for (const depth of counters.keys()) if (depth > info.depth) counters.delete(depth);
    if (info.kind !== "number") {
      counters.delete(info.depth);
      continue;
    }
    const previous = counters.get(info.depth);
    const expected = previous === undefined ? null : previous + 1;
    counters.set(info.depth, expected ?? info.num);
    result.push({
      from: line.from + info.indent.length, len: String(info.num).length,
      num: info.num, depth: info.depth, expected,
    });
  }
  return result;
}

const renumber = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || tr.isUserEvent("undo") || tr.isUserEvent("redo")) return tr;
  // Where each existing number moved to, and whether it started its list.
  const before = new Map<number, { start: boolean; depth: number }>();
  for (const item of numberedLines(tr.startState.doc)) {
    const pos = tr.changes.mapPos(item.from, 1, MapMode.TrackAfter);
    if (pos !== null) before.set(pos, { start: item.expected === null, depth: item.depth });
  }
  const changes: ChangeSpec[] = [];
  const counters = new Map<number, number>();
  const doc = tr.newDoc;
  for (let i = 1; i <= doc.lines; i++) {
    const line = doc.line(i);
    const info = parseLine(line.text);
    if (!isList(info.kind)) {
      counters.clear();
      continue;
    }
    for (const depth of counters.keys()) if (depth > info.depth) counters.delete(depth);
    if (info.kind !== "number") {
      counters.delete(info.depth);
      continue;
    }
    const from = line.from + info.indent.length;
    const previous = counters.get(info.depth);
    let value: number;
    if (previous !== undefined) value = previous + 1;
    else {
      // A list keeps its first number if that line already started it, or is new.
      const old = before.get(from);
      value = !old || (old.start && old.depth === info.depth) ? info.num : 1;
    }
    counters.set(info.depth, value);
    if (value !== info.num) {
      changes.push({ from, to: from + String(info.num).length, insert: String(value) });
    }
  }
  return changes.length ? [tr, { changes, sequential: true }] : tr;
});

/** Keeps the cursor on the visible side of hidden syntax. */
const keepCursorOutOfSyntax = EditorState.transactionFilter.of((tr) => {
  if (!tr.selection && !tr.docChanged) return tr;
  const state = tr.state;
  const old = tr.startState.selection.main.head;
  let moved = false;
  const ranges = state.selection.ranges.map((range) => {
    if (!range.empty) return range;
    const line = state.doc.lineAt(range.head);
    const prefix = hiddenPrefix(state, line.from, line.text);
    if (!prefix) return range;
    const divider = isDividerAt(state, line.from, line.text);
    const start = divider ? line.to : line.from + prefix;
    if (range.head >= start) return range;
    moved = true;
    // Moving left off the start of an element goes to the end of the line above.
    const leftward = !tr.docChanged && old === start && range.head < old && line.number > 1;
    return EditorSelection.cursor(leftward ? line.from - 1 : start);
  });
  if (!moved) return tr;
  const spec: TransactionSpec = {
    selection: EditorSelection.create(ranges, state.selection.mainIndex),
    sequential: true,
  };
  return [tr, spec];
});

// CodeMirror runs transaction filters from the last listed to the first.
export const permanentElements: Extension = [
  pendingDivider,
  keepCursorOutOfSyntax,
  renumber,
  noOrphanSyntax,
  typeBelowDivider,
];
