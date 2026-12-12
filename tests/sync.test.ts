import { describe, expect, it } from "vitest";
import { Base, Local, Remote, mergeNotes, sync } from "../src/lib/sync";

const DAY = "Notes/2026/DEC/12-12-26.md";
const CODE = "Code/2026/DEC/12-12-26.txt";

function drive(files: Record<string, string> = {}) {
  let next = 0;
  const versions: Record<string, string> = {};
  for (const path in files) versions[path] = String(next++);
  let reads = 0;
  const remote: Remote & { files: typeof files; reads: () => number } = {
    files,
    reads: () => reads,
    list: async () => Object.keys(files).map((path) => ({ path, version: versions[path] })),
    read: async (path) => (reads++, files[path]),
    write: async (path, content) => {
      files[path] = content;
      return (versions[path] = String(next++));
    },
  };
  return remote;
}

function device(files: Record<string, string> = {}) {
  const local: Local & { files: typeof files } = {
    files,
    list: async () => Object.keys(files),
    read: async (path) => files[path] ?? null,
    write: async (path, content) => void (files[path] = content),
  };
  return local;
}

describe("sync", () => {
  it("carries a day between two devices and merges what both changed", async () => {
    const cloud = drive();
    const pc = device({ [DAY]: "milk" });
    const phone = device();
    const pcBase: Base = {};
    const phoneBase: Base = {};

    expect((await sync(pc, cloud, pcBase)).uploaded).toEqual([DAY]);
    expect((await sync(phone, cloud, phoneBase)).downloaded).toEqual([DAY]);
    expect(phone.files[DAY]).toBe("milk");

    phone.files[DAY] = "milk\neggs";
    await sync(phone, cloud, phoneBase);
    await sync(pc, cloud, pcBase);
    expect(pc.files[DAY]).toBe("milk\neggs");

    pc.files[DAY] = "milk\neggs\ntea";
    phone.files[DAY] = "milk\neggs\n<!-- block -->\njam";
    await sync(pc, cloud, pcBase);
    expect((await sync(phone, cloud, phoneBase)).merged).toEqual([DAY]);
    await sync(pc, cloud, pcBase);
    expect(pc.files[DAY]).toBe(phone.files[DAY]);
    expect(pc.files[DAY]).toContain("tea");
    expect(pc.files[DAY]).toContain("jam");
  });

  it("downloads nothing when nothing changed", async () => {
    const cloud = drive();
    const pc = device({ [DAY]: "milk" });
    const base: Base = {};
    await sync(pc, cloud, base);
    const report = await sync(pc, cloud, base);
    expect(cloud.reads()).toBe(0);
    expect([...report.uploaded, ...report.downloaded, ...report.merged]).toEqual([]);
  });

  it("ignores remote names that are not notes", async () => {
    const pc = device();
    await sync(pc, drive({ "../../evil.md": "x", "Notes/notes.md": "y" }), {});
    expect(pc.files).toEqual({});
  });

  it("does not overwrite text typed during the sync", async () => {
    const cloud = drive({ [DAY]: "from the phone" });
    const pc = device({ [DAY]: "old" });
    const base: Base = { [DAY]: { text: "old", version: "before" } };
    const read = cloud.read;
    cloud.read = async (path) => {
      pc.files[DAY] = "typed just now";
      return read(path);
    };
    await sync(pc, cloud, base);
    expect(pc.files[DAY]).toBe("typed just now");
    expect(base[DAY].text).toBe("old");
  });

  it("carries on past a file that fails", async () => {
    const cloud = drive();
    const write = cloud.write;
    cloud.write = async (path, content) => {
      if (path === CODE) throw new Error("offline");
      return write(path, content);
    };
    const base: Base = {};
    const report = await sync(device({ [CODE]: "a", [DAY]: "b" }), cloud, base);
    expect(report.failed.map((f) => f.path)).toEqual([CODE]);
    expect(report.uploaded).toEqual([DAY]);
    expect(base[CODE]).toBeUndefined();
  });
});

describe("mergeNotes", () => {
  const sep = "\n<!-- block -->\n";

  it("keeps both versions of a block edited on both ends", () => {
    expect(mergeNotes(DAY, "milk", "milk, two", "oat milk")).toBe(`milk, two${sep}oat milk`);
  });

  it("drops a block one end removed and the other left alone", () => {
    expect(mergeNotes(DAY, `a${sep}b`, "a", `a${sep}b${sep}c`)).toBe(`a${sep}c`);
  });

  it("drops the empty block of a day that was only opened", () => {
    expect(mergeNotes(DAY, "", "", "milk")).toBe("milk");
  });

  it("keeps each Code block's language", () => {
    expect(mergeNotes(CODE, "", "<!-- block python -->\nx = 1", "<!-- block json -->\n{}"))
      .toBe("<!-- block python -->\nx = 1\n<!-- block json -->\n{}");
  });
});
