import { describe, expect, it } from "vitest";
import { Send, createDrive } from "../src/lib/drive";

interface Fake { id: string; name: string; mimeType: string; parents: string[]; content?: string }

/** Just enough of Drive: list by parent or name, create, replace and download. */
function fakeDrive(items: Fake[] = []) {
  let next = 0;
  const shown = (f: Fake) => ({
    ...f,
    md5Checksum: f.content === undefined ? undefined : `sum:${f.content}`,
  });
  const send: Send = async (address, init) => {
    const url = new URL(address);
    const id = url.pathname.split("/files/")[1];
    const body = String(init?.body ?? "");
    if (init?.method === "PATCH") {
      const file = items.find((f) => f.id === id)!;
      file.content = body;
      return Response.json(shown(file));
    }
    if (init?.method === "POST") {
      const parts = url.searchParams.get("uploadType")
        ? body.split(/--todaynotes-[\w-]+(?:--)?/).slice(1, 3).map((p) => p.split("\r\n\r\n")[1].replace(/\r\n$/, ""))
        : [body];
      const about = JSON.parse(parts[0]);
      const file: Fake = { id: `id${next++}`, mimeType: "text/plain", content: parts[1], ...about };
      items.push(file);
      return Response.json(shown(file));
    }
    if (id) return new Response(items.find((f) => f.id === id)!.content);
    const q = url.searchParams.get("q")!;
    const parents = [...q.matchAll(/'([^']+)' in parents/g)].map((m) => m[1]);
    const name = /name = '([^']+)'/.exec(q)?.[1];
    return Response.json({
      files: items.filter((f) => parents.includes(f.parents[0]) && (!name || f.name === name)).map(shown),
    });
  };
  return { items, send };
}

const DAY = "Notes/2026/DEC/12-12-26.md";

describe("createDrive", () => {
  it("creates the folders, then finds, reads and replaces the file", async () => {
    const cloud = fakeDrive();
    const first = createDrive(cloud.send);
    expect(await first.list()).toEqual([]);
    expect(await first.write(DAY, "milk\neggs")).toBe("sum:milk\neggs");

    const second = createDrive(cloud.send);
    expect(await second.list()).toEqual([{ path: DAY, version: "sum:milk\neggs" }]);
    expect(await second.read(DAY)).toBe("milk\neggs");
    await second.write(DAY, "tea");
    expect(cloud.items.map((f) => f.name)).toEqual(["TodayNotes", "Notes", "2026", "DEC", "12-12-26.md"]);
    expect(cloud.items[4].content).toBe("tea");
  });

  it("leaves other things in the folder alone", async () => {
    const cloud = fakeDrive([
      { id: "r", name: "TodayNotes", mimeType: "application/vnd.google-apps.folder", parents: ["root"] },
      { id: "p", name: "Photos", mimeType: "application/vnd.google-apps.folder", parents: ["r"] },
      { id: "x", name: "readme.txt", mimeType: "text/plain", parents: ["r"], content: "x" },
    ]);
    expect(await createDrive(cloud.send).list()).toEqual([]);
  });

  it("reports what Drive refused", async () => {
    const drive = createDrive(async () => new Response("no access", { status: 403 }));
    await expect(drive.list()).rejects.toThrow("Google Drive 403: no access");
  });
});
