/** Pure parsing of the Markdown that Notes mode renders as permanent elements. */

export type Kind = "text" | "bullet" | "task" | "number" | "heading" | "divider";

export interface LineInfo {
  kind: Kind;
  /** Leading whitespace of a list item. */
  indent: string;
  depth: number;
  /** Length of the hidden syntax at the start of the line (indent included). */
  prefix: number;
  bullet: string;
  num: number;
  checked: boolean;
  level: number;
}

const TASK = /^([\t ]*)([-*+]) \[([ xX])\] /;
const BULLET = /^([\t ]*)([-*+]) /;
const NUMBER = /^([\t ]*)(\d{1,9})\. /;
const HEADING = /^(#{1,6}) /;

export function indentDepth(indent: string): number {
  const tabs = indent.split("\t").length - 1;
  return tabs + Math.ceil((indent.length - tabs) / 4);
}

export function parseLine(text: string): LineInfo {
  const info: LineInfo = {
    kind: "text", indent: "", depth: 0, prefix: 0, bullet: "-", num: 0, checked: false, level: 0,
  };
  const list = (kind: Kind, m: RegExpExecArray): LineInfo => ({
    ...info, kind, indent: m[1], depth: indentDepth(m[1]), prefix: m[0].length,
  });
  let m: RegExpExecArray | null;
  if (text === "---") return { ...info, kind: "divider", prefix: 3 };
  if ((m = TASK.exec(text))) return { ...list("task", m), bullet: m[2], checked: m[3] !== " " };
  if ((m = BULLET.exec(text))) return { ...list("bullet", m), bullet: m[2] };
  if ((m = NUMBER.exec(text))) return { ...list("number", m), num: Number(m[2]) };
  if ((m = HEADING.exec(text))) return { ...info, kind: "heading", level: m[1].length, prefix: m[0].length };
  return info;
}

export const isList = (kind: Kind) => kind === "bullet" || kind === "task" || kind === "number";

export interface Span {
  type: "bold" | "italic" | "strike" | "underline" | "link";
  from: number;
  contentFrom: number;
  contentTo: number;
  to: number;
  /** Where a link goes. */
  url?: string;
}

/** The kinds of formatting that the format buttons toggle. */
export type FormatType = Exclude<Span["type"], "link">;

const INLINE: [FormatType, RegExp, number, number][] = [
  ["bold", /\*\*(?=\S)(.+?)(?<=\S)\*\*(?!\*)/g, 2, 2],
  ["italic", /(?<![*\\])\*(?![*\s])([^*\n]+?)(?<!\s)\*(?!\*)/g, 1, 1],
  // The inner italic of ***bold italic***.
  ["italic", /(?<=\*\*)\*(?![*\s])([^*\n]+?)(?<!\s)\*(?=\*\*)/g, 1, 1],
  ["italic", /(?<![\w\\])_(?![_\s])([^_\n]+?)(?<!\s)_(?!\w)/g, 1, 1],
  ["strike", /~~(?=\S)(.+?)(?<=\S)~~/g, 2, 2],
  ["underline", /<u>(.+?)<\/u>/g, 3, 4],
];

// [text](address). Parentheses inside an address are written %28 and %29.
const LINK = /(?<!!)\[([^\][\n]+)\]\(((?:https?:\/\/|mailto:)[^\s()]+)\)/gi;

/**
 * The address to store for what the user typed, or null if it is not one. Only web and
 * mail addresses are accepted, so a link can never point at a file or a program.
 */
export function normalizeUrl(input: string): string | null {
  let url = input.trim();
  if (/\s/.test(url) || !url) return null;
  if (!/^(https?:\/\/|mailto:)/i.test(url)) {
    if (/^[^@/:]+@[^@/:]+\.[a-z]{2,}$/i.test(url)) url = `mailto:${url}`;
    else if (/^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]\S*)?$/.test(url)) url = `https://${url}`;
    else return null;
  }
  url = url.replace(/\(/g, "%28").replace(/\)/g, "%29");
  return /^(https?:\/\/|mailto:)[^\s"^]+$/i.test(url) ? url : null;
}

/**
 * A line as it reads on screen, without the hidden syntax. With `urls`, a link's
 * address is kept after its text, as in "text (address)".
 */
export function plainText(line: string, urls = false): string {
  const text = line.slice(parseLine(line).prefix);
  const spans = parseInline(text);
  let out = "";
  for (let i = 0; i < text.length; i++) {
    if (!spans.some((s) => (i >= s.from && i < s.contentFrom) || (i >= s.contentTo && i < s.to))) out += text[i];
    if (urls) for (const s of spans) if (s.type === "link" && i + 1 === s.contentTo) out += ` (${s.url})`;
  }
  return out;
}

/** Inline formatting spans, with positions relative to the given text. */
export function parseInline(text: string): Span[] {
  const spans: Span[] = [];
  for (const [type, re, open, close] of INLINE) {
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const from = m.index;
      const to = from + m[0].length;
      spans.push({ type, from, contentFrom: from + open, contentTo: to - close, to });
    }
  }
  for (let m = (LINK.lastIndex = 0, LINK.exec(text)); m; m = LINK.exec(text)) {
    const from = m.index;
    const contentTo = from + 1 + m[1].length;
    spans.push({ type: "link", from, contentFrom: from + 1, contentTo, to: from + m[0].length, url: m[2] });
  }
  // Nothing else is read inside an address, which stays hidden.
  const links = spans.filter((s) => s.type === "link");
  return spans
    .filter((s) => s.type === "link" || !links.some((l) => s.from < l.to && s.to > l.contentTo))
    .sort((a, b) => a.from - b.from);
}
