import { describe, expect, test, vi } from "vitest";
import { buildTree, joinBlocks, joinCode, notePath, parsePath, splitBlocks, splitCode } from "../src/lib/files";
import { createSaver } from "../src/lib/saver";

describe("file names", () => {
  test("follow mode/year/MMM/DD-MM-YY", () => {
    const date = new Date(2026, 10, 9);
    expect(notePath("Notes", date)).toBe("Notes/2026/NOV/09-11-26.md");
    expect(notePath("HTML", date)).toBe("HTML/2026/NOV/09-11-26.html");
    expect(parsePath("MD/2026/NOV/09-11-26.md")?.date).toEqual(date);
    expect(parsePath("Notes/2026/ABC/09-11-26.md")).toBeNull();
  });

  test("sidebar order is ascending, with months in calendar order", () => {
    const tree = buildTree([
      "Notes/2027/JAN/01-01-27.md",
      "Notes/2026/SEP/10-09-26.md",
      "Notes/2026/APR/02-04-26.md",
      "Notes/2026/SEP/02-09-26.md",
    ]);
    expect(tree.Notes.map((y) => y.year)).toEqual(["2026", "2027"]);
    expect(tree.Notes[0].months.map((m) => m.month)).toEqual(["APR", "SEP"]);
    expect(tree.Notes[0].months[1].files.map((f) => f.name)).toEqual(["02-09-26", "10-09-26"]);
  });
});

describe("blocks", () => {
  test("survive a save and reload", () => {
    for (const blocks of [[""], ["a\n", "", "---\nb"], ["", ""]]) {
      expect(splitBlocks(joinBlocks(blocks))).toEqual(blocks);
    }
  });

  test("accept Windows line endings", () => {
    expect(splitBlocks("a\r\n<!-- block -->\r\nb")).toEqual(["a", "b"]);
  });
});

describe("autosave", () => {
  test("keeps text after a failed write and saves it later", async () => {
    vi.useFakeTimers();
    const disk = new Map<string, string>();
    let broken = true;
    const errors: (string | null)[] = [];
    const saver = createSaver(async (p, c) => {
      if (broken) throw new Error("disk full");
      disk.set(p, c);
    }, (e) => errors.push(e));
    saver.queue("a", "one");
    expect(await saver.flush()).toBe(false);
    expect(saver.dirty).toBe(true);
    broken = false;
    await vi.advanceTimersByTimeAsync(3000);
    expect(disk.get("a")).toBe("one");
    expect(errors.at(-1)).toBeNull();
    vi.useRealTimers();
  });

  test("writes only the latest text", async () => {
    const writes: string[] = [];
    const saver = createSaver(async (_, c) => void writes.push(c), () => {});
    saver.queue("a", "1");
    saver.queue("a", "12");
    await saver.flush();
    expect(writes).toEqual(["12"]);
  });
});

describe("Code files", () => {
  test("have their own folder and .txt files", () => {
    expect(notePath("Code", new Date(2026, 11, 6))).toBe("Code/2026/DEC/06-12-26.txt");
    expect(parsePath("Code/2026/DEC/06-12-26.txt")?.mode).toBe("Code");
    expect(parsePath("Code/2026/DEC/06-12-26.md")).toBeNull();
    expect(parsePath("HTML/2026/DEC/06-12-26.txt")).toBeNull();
  });

  test("blocks keep their language and text through a save and a load", () => {
    const blocks = [
      { lang: "python" as const, text: "print('a')\n" },
      { lang: "plain" as const, text: "" },
      { lang: "json" as const, text: '{"a": 1}' },
    ];
    expect(splitCode(joinCode(blocks))).toEqual(blocks);
  });

  test("an empty file is one empty plain block, and stray text is kept", () => {
    expect(splitCode("")).toEqual([{ lang: "plain", text: "" }]);
    expect(splitCode("loose\n<!-- block rust -->\nfn x() {}")).toEqual([
      { lang: "plain", text: "loose" }, { lang: "rust", text: "fn x() {}" },
    ]);
    expect(splitCode("<!-- block unknown -->\nx")).toEqual([{ lang: "plain", text: "x" }]);
  });
});
