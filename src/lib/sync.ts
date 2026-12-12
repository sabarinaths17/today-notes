/** Two-way sync of note files with a remote copy. No DOM, no network: both ends are passed in. */
import { joinBlocks, joinCode, parsePath, splitBlocks, splitCode } from "./files";

export interface Local {
  list(): Promise<string[]>;
  read(path: string): Promise<string | null>;
  write(path: string, content: string): Promise<void>;
}

export interface Remote {
  /** Each file with a version that changes whenever its content does. */
  list(): Promise<{ path: string; version: string }[]>;
  read(path: string): Promise<string>;
  /** Creates or replaces the file and returns its new version. */
  write(path: string, content: string): Promise<string>;
}

/** What both ends held after the last sync, by path. Kept between launches. */
export type Base = Record<string, { text: string; version: string }>;

export interface Report {
  uploaded: string[];
  downloaded: string[];
  merged: string[];
  failed: { path: string; error: string }[];
}

/** A file's blocks, each as the text that stands for it on disk. */
function blocksOf(path: string, text: string): string[] {
  return parsePath(path)?.mode === "Code"
    ? splitCode(text).map((block) => joinCode([block]))
    : splitBlocks(text);
}

const isBlank = (block: string) => !block.replace(/^<!-- block [a-z]+ -->/, "").trim();

/**
 * Both ends changed since the last sync. Blocks are kept or dropped whole: one that a
 * side removed or rewrote goes, unless the other side still has it as something new.
 * A block edited on both ends therefore appears twice, and no typing is lost.
 */
export function mergeNotes(path: string, base: string, local: string, remote: string): string {
  const [before, here, there] = [base, local, remote].map((text) => blocksOf(path, text));
  const kept = here.filter((block) => there.includes(block) || !before.includes(block));
  const added = there.filter((block) => !here.includes(block) && !before.includes(block));
  const all = [...kept, ...added];
  const written = all.filter((block) => !isBlank(block));
  const blocks = written.length ? written : blocksOf(path, "");
  return parsePath(path)?.mode === "Code" ? blocks.join("\n") : joinBlocks(blocks);
}

/**
 * Brings both ends up to date and updates `base` for each file that succeeded. A file
 * missing from one end is copied to it, so deleting a file does not delete the other copy.
 */
export async function sync(local: Local, remote: Remote, base: Base): Promise<Report> {
  const report: Report = { uploaded: [], downloaded: [], merged: [], failed: [] };
  const versions = new Map((await remote.list()).map((f) => [f.path, f.version]));
  const paths = new Set([...(await local.list()), ...versions.keys()]);

  for (const path of [...paths].sort()) {
    // The remote end is not trusted to name files.
    if (!parsePath(path)) continue;
    try {
      const mine = await local.read(path);
      const version = versions.get(path);
      const last = base[path];
      const unmoved = version !== undefined && version === last?.version;
      if (unmoved && mine === last.text) continue;
      const theirs = version === undefined ? null : unmoved ? last.text : await remote.read(path);

      let result: string;
      let done: string[] | null = null;
      if (theirs === null) [result, done] = [mine!, report.uploaded];
      else if (mine === null) [result, done] = [theirs, report.downloaded];
      else if (mine === theirs) result = mine;
      else if (mine === last?.text) [result, done] = [theirs, report.downloaded];
      else if (theirs === last?.text) [result, done] = [mine, report.uploaded];
      else [result, done] = [mergeNotes(path, last?.text ?? "", mine, theirs), report.merged];

      const newVersion = result === theirs ? version! : await remote.write(path, result);
      if (result !== mine) {
        // Typed into while this file was syncing: leave it for the next run.
        if ((await local.read(path)) !== mine) continue;
        await local.write(path, result);
      }
      base[path] = { text: result, version: newVersion };
      done?.push(path);
    } catch (error) {
      report.failed.push({ path, error: String(error) });
    }
  }
  return report;
}
