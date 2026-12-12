/** The notes folder in the user's Google Drive, as the remote end of a sync. */
import { MODES, parsePath } from "./files";
import type { Remote } from "./sync";

/** `fetch` with the signed-in user's token already added. */
export type Send = (url: string, init?: RequestInit) => Promise<Response>;

/** The folder in "My Drive" that holds Notes, Code, HTML and MD. */
export const ROOT = "TodayNotes";

const API = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const FOLDER = "application/vnd.google-apps.folder";
/** Parents asked about in one query, which keeps the address a sensible length. */
const BATCH = 40;

interface Item {
  id: string;
  name: string;
  mimeType: string;
  md5Checksum?: string;
  modifiedTime?: string;
  parents?: string[];
}

/** The email of the Google account being synced with. */
export async function driveAccount(send: Send): Promise<string> {
  const response = await send("https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)");
  if (!response.ok) throw new Error(`Google Drive ${response.status}`);
  return (await response.json()).user.emailAddress;
}

export function createDrive(send: Send): Remote {
  /** Ids by path, filled by `list`. Folder paths end in "/"; the root is "". */
  let ids = new Map<string, string>();

  async function request(url: string, init?: RequestInit) {
    const response = await send(url, init);
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      throw new Error(`Google Drive ${response.status}: ${detail}`);
    }
    return response;
  }

  async function query(q: string): Promise<Item[]> {
    const items: Item[] = [];
    let page = "";
    do {
      const params = new URLSearchParams({
        q: `(${q}) and trashed = false`,
        fields: "nextPageToken,files(id,name,mimeType,md5Checksum,modifiedTime,parents)",
        pageSize: "1000",
        ...(page ? { pageToken: page } : {}),
      });
      const body = await (await request(`${API}?${params}`)).json();
      items.push(...body.files);
      page = body.nextPageToken ?? "";
    } while (page);
    return items;
  }

  async function makeFolder(name: string, parent: string): Promise<string> {
    const response = await request(`${API}?fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent] }),
    });
    return (await response.json()).id;
  }

  /** The id of a folder path such as "Notes/2026/DEC/", making what is missing. */
  async function folder(path: string): Promise<string> {
    const known = ids.get(path);
    if (known) return known;
    const parts = path.split("/").slice(0, -1);
    const name = parts.pop()!;
    const parent = await folder(parts.map((p) => `${p}/`).join(""));
    const id = await makeFolder(name, parent);
    ids.set(path, id);
    return id;
  }

  return {
    async list() {
      ids = new Map();
      const roots = await query(`name = '${ROOT}' and mimeType = '${FOLDER}' and 'root' in parents`);
      ids.set("", roots[0]?.id ?? (await makeFolder(ROOT, "root")));
      const files = new Map<string, Item>();
      let level = [{ id: ids.get("")!, path: "" }];
      // Mode, year, month, then the files: four levels and no deeper.
      for (let depth = 0; depth < 4 && level.length; depth++) {
        const paths = new Map(level.map((f) => [f.id, f.path]));
        const next: typeof level = [];
        for (let at = 0; at < level.length; at += BATCH) {
          const parents = level.slice(at, at + BATCH).map((f) => `'${f.id}' in parents`);
          for (const item of await query(parents.join(" or "))) {
            const above = paths.get(item.parents?.find((p) => paths.has(p)) ?? "");
            if (above === undefined) continue;
            if (item.mimeType === FOLDER) {
              const path = `${above}${item.name}/`;
              if (ids.has(path) || (depth === 0 && !(MODES as readonly string[]).includes(item.name))) continue;
              ids.set(path, item.id);
              next.push({ id: item.id, path });
            } else {
              const path = above + item.name;
              if (!parsePath(path) || !item.md5Checksum) continue;
              // Drive allows two files with one name: the newer one counts.
              const other = files.get(path);
              if (!other || (item.modifiedTime ?? "") > (other.modifiedTime ?? "")) files.set(path, item);
            }
          }
        }
        level = next;
      }
      for (const [path, item] of files) ids.set(path, item.id);
      return [...files].map(([path, item]) => ({ path, version: item.md5Checksum! }));
    },

    async read(path) {
      return (await request(`${API}/${ids.get(path)}?alt=media`)).text();
    },

    async write(path, content) {
      const id = ids.get(path);
      let response: Response;
      if (id) {
        response = await request(`${UPLOAD}/${id}?uploadType=media&fields=id,md5Checksum`, {
          method: "PATCH",
          headers: { "Content-Type": "text/plain; charset=UTF-8" },
          body: content,
        });
      } else {
        const cut = path.lastIndexOf("/") + 1;
        const about = JSON.stringify({ name: path.slice(cut), parents: [await folder(path.slice(0, cut))] });
        const mark = `todaynotes-${crypto.randomUUID()}`;
        response = await request(`${UPLOAD}?uploadType=multipart&fields=id,md5Checksum`, {
          method: "POST",
          headers: { "Content-Type": `multipart/related; boundary=${mark}` },
          body: `--${mark}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${about}\r\n` +
            `--${mark}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${content}\r\n--${mark}--`,
        });
      }
      const saved = await response.json();
      ids.set(path, saved.id);
      return saved.md5Checksum;
    },
  };
}
