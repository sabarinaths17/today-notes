/** File naming, the sidebar tree and the block format. No DOM, no storage. */

export const MODES = ["Notes", "HTML", "MD"] as const;
export type Mode = (typeof MODES)[number];

export const MONTHS = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
];

const two = (n: number) => String(n).padStart(2, "0");

/** DD-MM-YY, the title and file name of a day. */
export const dayName = (date: Date) =>
  `${two(date.getDate())}-${two(date.getMonth() + 1)}-${two(date.getFullYear() % 100)}`;

export const notePath = (mode: Mode, date: Date) =>
  `${mode}/${date.getFullYear()}/${MONTHS[date.getMonth()]}/${dayName(date)}.${mode === "HTML" ? "html" : "md"}`;

export interface NoteFile {
  path: string;
  mode: Mode;
  year: string;
  month: string;
  name: string;
  date: Date;
}

export function parsePath(path: string): NoteFile | null {
  const m = /^(Notes|HTML|MD)\/(\d{4})\/([A-Z]{3})\/((\d\d)-(\d\d)-\d\d)\.(?:md|html)$/.exec(path);
  if (!m || !MONTHS.includes(m[3])) return null;
  return {
    path, mode: m[1] as Mode, year: m[2], month: m[3], name: m[4],
    date: new Date(Number(m[2]), Number(m[6]) - 1, Number(m[5])),
  };
}

export type Tree = Record<Mode, { year: string; months: { month: string; files: NoteFile[] }[] }[]>;

/** Mode → year → month → date, each ascending, months in calendar order. */
export function buildTree(paths: string[]): Tree {
  const tree: Tree = { Notes: [], HTML: [], MD: [] };
  const files = paths.map(parsePath).filter((f): f is NoteFile => !!f)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  for (const file of files) {
    const years = tree[file.mode];
    let year = years.find((y) => y.year === file.year);
    if (!year) years.push((year = { year: file.year, months: [] }));
    let month = year.months.find((m) => m.month === file.month);
    if (!month) year.months.push((month = { month: file.month, files: [] }));
    month.files.push(file);
  }
  return tree;
}

const SEPARATOR = "<!-- block -->";

/** A day's file is one or more blocks separated by an HTML comment line. */
export function splitBlocks(text: string): string[] {
  const blocks: string[][] = [[]];
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (line === SEPARATOR) blocks.push([]);
    else blocks[blocks.length - 1].push(line);
  }
  return blocks.map((lines) => lines.join("\n"));
}

export const joinBlocks = (blocks: string[]) => blocks.join(`\n${SEPARATOR}\n`);
