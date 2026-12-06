import { history, undo } from "@codemirror/commands";
import { EditorState, StateCommand } from "@codemirror/state";
import { describe, expect, test } from "vitest";
import { backspace, deleteForward, enter, format, indent, link, makeBullet, makeTask, outdent } from "../src/editor/commands";
import { pendingDivider, permanentElements } from "../src/editor/rules";
import { normalizeUrl, parseInline, parseLine } from "../src/editor/syntax";

/** An editor without a window. "|" in the text marks the cursor; two mark a selection. */
function editor(marked: string) {
  const first = marked.indexOf("|");
  const last = marked.lastIndexOf("|");
  const doc = marked.replaceAll("|", "");
  let state = EditorState.create({
    doc,
    selection: { anchor: first, head: last > first ? last - 1 : first },
    extensions: [permanentElements, history(), EditorState.tabSize.of(4)],
  });
  const api = {
    get state() { return state; },
    run(command: StateCommand) {
      const handled = command({ state, dispatch: (tr) => { state = tr.state; } });
      return Object.assign(api, { handled });
    },
    type(text: string) {
      for (const ch of text) {
        const { from, to } = state.selection.main;
        state = state.update({
          changes: { from, to, insert: ch }, selection: { anchor: from + 1 }, userEvent: "input.type",
        }).state;
      }
      return api;
    },
    move(pos: number) {
      state = state.update({ selection: { anchor: pos }, userEvent: "select" }).state;
      return api;
    },
    cut() {
      const { from, to } = state.selection.main;
      state = state.update({ changes: { from, to }, userEvent: "delete.selection" }).state;
      return api;
    },
    get text() {
      const head = state.selection.main.head;
      const doc = state.doc.toString();
      return doc.slice(0, head) + "|" + doc.slice(head);
    },
    handled: false,
  };
  return api;
}

describe("parsing", () => {
  test("recognises each element", () => {
    expect(parseLine("- [x] a")).toMatchObject({ kind: "task", checked: true, prefix: 6 });
    expect(parseLine("\t\t- a")).toMatchObject({ kind: "bullet", depth: 2, prefix: 4 });
    expect(parseLine("12. a")).toMatchObject({ kind: "number", num: 12 });
    expect(parseLine("### a")).toMatchObject({ kind: "heading", level: 3 });
    expect(parseLine("---").kind).toBe("divider");
    for (const plain of ["-a", "#a", "1.a", "####### a", "----", "a - b"]) {
      expect(parseLine(plain).kind, plain).toBe("text");
    }
  });

  test("finds inline formatting without catching snake_case or sums", () => {
    expect(parseInline("**a** *b* ~~c~~ <u>d</u>").map((s) => s.type))
      .toEqual(["bold", "italic", "strike", "underline"]);
    expect(parseInline("***x***").map((s) => s.type)).toEqual(["bold", "italic"]);
    expect(parseInline("snake_case_name and 2 * 3 * 4")).toEqual([]);
  });
});

describe("Enter", () => {
  test.each([
    ["- a|", "- a\n- |"],
    ["- [x] a|", "- [x] a\n- [ ] |"],
    ["\t- a|", "\t- a\n\t- |"],
    ["1. a|", "1. a\n2. |"],
    ["- ab|cd", "- ab\n- |cd"],
  ])("continues %j", (before, after) => {
    expect(editor(before).run(enter).text).toBe(after);
  });

  test("on an empty item outdents, then removes the marker", () => {
    const e = editor("- a\n\t\t- |");
    expect(e.run(enter).text).toBe("- a\n\t- |");
    expect(e.run(enter).text).toBe("- a\n- |");
    expect(e.run(enter).text).toBe("- a\n|");
  });

  test("after a heading starts a plain line", () => {
    expect(editor("# Title|").run(enter).text).toBe("# Title\n|");
    expect(editor("# |Title").run(enter).text).toBe("\n# |Title");
  });
});

describe("Backspace", () => {
  test("removes the marker first, then behaves normally", () => {
    const e = editor("a\n- [ ] |b");
    expect(e.run(backspace).text).toBe("a\n|b");
    expect(e.run(backspace).text).toBe("a|b");
  });

  test("keeps the indent when removing a nested marker", () => {
    expect(editor("\t- |b").run(backspace).text).toBe("\t|b");
  });

  test("removes a heading without showing its hashes", () => {
    expect(editor("## |Title").run(backspace).text).toBe("|Title");
  });

  test("deletes a divider as one piece", () => {
    expect(editor("a\n---|\nb").run(backspace).text).toBe("a\n|\nb");
    expect(editor("---\n|b").run(backspace).text).toBe("|b");
    expect(editor("---\n|").run(backspace).text).toBe("---|");
  });

  test("never reveals formatting markers", () => {
    expect(editor("**ab**|").run(backspace).text).toBe("**a|**");
    expect(editor("x **a**|").run(backspace).text).toBe("x |");
    expect(editor("x **|ab**").run(backspace).text).toBe("x|**ab**");
    expect(editor("***a***|").run(backspace).text).toBe("|");
  });
});

describe("Delete", () => {
  test("joins the next item without exposing its marker", () => {
    expect(editor("a|\n- [ ] b").run(deleteForward).text).toBe("a|b");
  });

  test("deletes a following divider", () => {
    expect(editor("a|\n---\nb").run(deleteForward).text).toBe("a|\nb");
  });
});

describe("indent", () => {
  test("indents lists and checkboxes to any depth", () => {
    const e = editor("- [ ] a|");
    for (let i = 0; i < 12; i++) e.run(indent);
    expect(parseLine(e.state.doc.toString()).depth).toBe(12);
    e.run(outdent);
    expect(parseLine(e.state.doc.toString()).depth).toBe(11);
  });

  test("indents every selected line", () => {
    expect(editor("|- a\n- b|").run(indent).state.doc.toString()).toBe("\t- a\n\t- b");
  });

  test("inserts a tab inside plain text", () => {
    expect(editor("ab|c").run(indent).text).toBe("ab\t|c");
  });

  test("leaves headings and dividers alone", () => {
    expect(editor("# a|").run(indent).text).toBe("# a|");
    expect(editor("---|").run(indent).text).toBe("---|");
  });
});

describe("numbering", () => {
  test("continues when the next number is typed", () => {
    const e = editor("1. a\n|").type("1. b");
    expect(e.state.doc.toString()).toBe("1. a\n2. b");
  });

  test("renumbers after inserting in the middle", () => {
    expect(editor("1. a|\n2. b").run(enter).text).toBe("1. a\n2. |\n3. b");
  });

  test("renumbers after removing an item", () => {
    expect(editor("1. a\n|2. b\n|3. c").cut().state.doc.toString()).toBe("1. a\n2. c");
    expect(editor("|1. a\n|2. b\n3. c").cut().state.doc.toString()).toBe("1. b\n2. c");
  });

  test("numbers each indent level separately", () => {
    const e = editor("1. a\n2. b|\n3. c");
    expect(e.run(indent).state.doc.toString()).toBe("1. a\n\t1. b\n2. c");
    expect(e.run(outdent).state.doc.toString()).toBe("1. a\n2. b\n3. c");
  });

  test("keeps a list that deliberately starts higher", () => {
    expect(editor("|").type("5. a").run(enter).text).toBe("5. a\n6. |");
  });

  test("undo restores the previous numbers", () => {
    const e = editor("1. a|\n2. b");
    e.run(enter).run(undo);
    expect(e.state.doc.toString()).toBe("1. a\n2. b");
  });
});

describe("shortcuts", () => {
  test("Ctrl+L and Ctrl+. create elements on plain lines", () => {
    expect(editor("buy milk|").run(makeTask).text).toBe("- [ ] buy milk|");
    expect(editor("|").run(makeBullet).text).toBe("- |");
    expect(editor("\ta|").run(makeTask).text).toBe("\t- [ ] a|");
  });

  test("a bullet becomes a checkbox and a checkbox becomes a bullet", () => {
    expect(editor("- milk|").run(makeTask).text).toBe("- [ ] milk|");
    expect(editor("- [ ] milk|").run(makeBullet).text).toBe("- milk|");
    expect(editor("- [x] milk|").run(makeBullet).text).toBe("- milk|");
    expect(editor("	* a|").run(makeTask).text).toBe("	* [ ] a|");
    expect(editor("	- [x] a|").run(makeBullet).text).toBe("	- a|");
    // Pressing the same shortcut again changes nothing, and the cursor stays in the text.
    expect(editor("- [ ] a|").run(makeTask).text).toBe("- [ ] a|");
    expect(editor("- a|").run(makeBullet).text).toBe("- a|");
  });

  test("switching back and forth keeps the text and can be undone", () => {
    const e = editor("- milk|");
    e.run(makeTask).run(makeBullet).run(makeTask);
    expect(e.state.doc.toString()).toBe("- [ ] milk");
    e.run(undo);
    expect(e.state.doc.toString()).toBe("- milk");
  });

  test("numbers, headings and dividers are never changed", () => {
    for (const doc of ["1. a|", "# a|"]) {
      expect(editor(doc).run(makeTask).text).toBe(doc);
      expect(editor(doc).run(makeBullet).text).toBe(doc);
    }
  });

  test("apply to every selected line", () => {
    expect(editor("|a\n\nb|").run(makeTask).state.doc.toString()).toBe("- [ ] a\n\n- [ ] b");
  });

  test("formatting toggles on and off", () => {
    const e = editor("say |hello| now");
    expect(e.run(format("bold")).state.doc.toString()).toBe("say **hello** now");
    expect(e.run(format("bold")).state.doc.toString()).toBe("say hello now");
  });
});

describe("permanent elements", () => {
  test("typing a marker creates the element", () => {
    const e = editor("|").type("- [ ] a");
    expect(parseLine(e.state.doc.toString()).kind).toBe("task");
  });

  test("the cursor cannot enter hidden syntax", () => {
    const e = editor("ab\n## Title|");
    expect(e.move(3).state.selection.main.head).toBe(6);
    // Moving left from the start of the heading goes to the line above.
    expect(e.move(5).state.selection.main.head).toBe(2);
  });

  test("three hyphens become a divider only after Enter", () => {
    const e = editor("|").type("---");
    expect(e.state.field(pendingDivider)).toBe(0);
    e.run(enter);
    expect(e.state.field(pendingDivider)).toBe(null);
    expect(e.text).toBe("---\n|");
    // Moving back onto it does not turn it into text again.
    e.move(0);
    expect(e.state.selection.main.head).toBe(3);
    expect(e.state.field(pendingDivider)).toBe(null);
  });

  test("typing on a divider starts a new line", () => {
    expect(editor("---|").type("a").text).toBe("---\na|");
  });

  test("a selection delete takes both formatting markers", () => {
    expect(editor("x |**|ab**").cut().state.doc.toString()).toBe("x ab");
    expect(editor("x |**ab|**").cut().state.doc.toString()).toBe("x ");
  });

  test("a selection delete never joins raw syntax onto text", () => {
    expect(editor("ab|c\n|- d").cut().state.doc.toString()).toBe("abd");
  });
});

describe("links", () => {
  test("a link shows its text and hides the address", () => {
    const [span] = parseInline("see [docs](https://example.com/a_b_c) now");
    expect(span).toMatchObject({ type: "link", url: "https://example.com/a_b_c", contentFrom: 5, contentTo: 9 });
    // The _b_ inside the address is not read as italic.
    expect(parseInline("[docs](https://example.com/a_b_c)").map((s) => s.type)).toEqual(["link"]);
  });

  test("task boxes, images and unsafe addresses are not links", () => {
    expect(parseInline("- [ ] task")).toEqual([]);
    expect(parseInline("![pic](https://example.com/p.png)")).toEqual([]);
    expect(parseInline("[x](file:///C:/secret)")).toEqual([]);
    expect(parseInline("[x](javascript:alert(1))")).toEqual([]);
  });

  test("addresses are cleaned up or refused", () => {
    expect(normalizeUrl(" https://a.com/x ")).toBe("https://a.com/x");
    expect(normalizeUrl("example.com/page")).toBe("https://example.com/page");
    expect(normalizeUrl("me@example.com")).toBe("mailto:me@example.com");
    expect(normalizeUrl("https://a.com/f(1)")).toBe("https://a.com/f%281%29");
    for (const bad of ["", "hello", "C:\Windows", "file:///x", "javascript:alert(1)", "a b.com"]) {
      expect(normalizeUrl(bad)).toBeNull();
    }
  });

  test("Ctrl+K style command links the selection, the word, or the address itself", () => {
    expect(editor("say |hello| there").run(link("example.com")).state.doc.toString())
      .toBe("say [hello](https://example.com) there");
    expect(editor("say hel|lo there").run(link("example.com")).state.doc.toString())
      .toBe("say [hello](https://example.com) there");
    expect(editor("|").run(link("https://a.com")).state.doc.toString()).toBe("[https://a.com](https://a.com)");
    expect(editor("|x|").run(link("nonsense")).handled).toBe(false);
  });

  test("the list marker stays outside the link", () => {
    expect(editor("|- hello|").run(link("example.com")).state.doc.toString())
      .toBe("- [hello](https://example.com)");
    expect(editor("|## Title|").run(link("example.com")).state.doc.toString())
      .toBe("## [Title](https://example.com)");
  });

  test("linking inside a link changes where it goes", () => {
    expect(editor("[he|llo](https://a.com)").run(link("https://b.com")).state.doc.toString())
      .toBe("[hello](https://b.com)");
  });

  test("emptying a link's text removes the whole link", () => {
    expect(editor("[a|](https://a.com)").run(backspace).state.doc.toString()).toBe("");
  });
});
