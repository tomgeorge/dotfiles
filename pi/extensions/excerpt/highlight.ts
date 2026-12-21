import { cells, TABLE_SEPARATOR } from "./table.ts";

// Marks a span of Markdown with terminal styling while keeping it the same
// Markdown: each line is wrapped on its own, after any list marker, heading
// hashes, or quote marker; table rows are wrapped cell by cell; and no mark
// touches an emphasis or code delimiter, whose meaning depends on its neighbors.

export interface Span {
  readonly start: number;
  readonly end: number;
}

export interface Mark {
  readonly on: string;
  readonly off: string;
}

// shortcut: a code line starting with "# " or "- " loses those characters from
// the highlight; track fenced regions if that bothers.
const PREFIX = /^\s*(?:(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?|#{1,6}\s+|>\s?)*/;
const prefixLength = (line: string) => PREFIX.exec(line)?.[0].length ?? 0;
const FENCE = /^\s*(?:```|~~~)/;
// A mark ends in a letter ("\x1b[7m"); next to one of these it would change
// whether the delimiter opens or closes, as in "_italic_".
const DELIMITERS = "*_~`";

export function highlight(src: string, sel: Span, mark: Mark): string {
  const lines = src.split("\n");
  const tableRows = tableLines(lines);
  let start = 0;
  return lines
    .map((line, i) => {
      const lineStart = start;
      start += line.length + 1;
      const from = Math.max(sel.start, lineStart) - lineStart;
      const to = Math.min(sel.end, lineStart + line.length) - lineStart;
      // Syntax checks look past the line's quote and list markers, so they hold inside containers.
      const prefix = prefixLength(line);
      const body = line.slice(prefix);
      if (from >= to || FENCE.test(body) || TABLE_SEPARATOR.test(body)) return line;
      const spans = tableRows.has(i)
        ? cells(body).map((c) => clip({ start: prefix + c.start, end: prefix + c.end }, from, to))
        : [clip({ start: prefix, end: line.length }, from, to)];
      return wrapSpans(line, spans.map((s) => insideDelimiters(line, s)), mark);
    })
    .join("\n");
}

/** Indexes of lines in a table: runs of lines with a pipe that include a separator row. */
function tableLines(lines: readonly string[]): Set<number> {
  const rows = new Set<number>();
  let run: number[] = [];
  const close = () => {
    if (run.some((i) => TABLE_SEPARATOR.test(lines[i].slice(prefixLength(lines[i]))))) run.forEach((i) => rows.add(i));
    run = [];
  };
  lines.forEach((line, i) => (line.includes("|") ? run.push(i) : close()));
  close();
  return rows;
}

function clip(span: Span, from: number, to: number): Span {
  return { start: Math.max(span.start, from), end: Math.min(span.end, to) };
}

function insideDelimiters(line: string, span: Span): Span {
  let { start, end } = span;
  while (start < end && DELIMITERS.includes(line[start])) start++;
  while (end > start && DELIMITERS.includes(line[end - 1])) end--;
  return { start, end };
}

// Right to left, so earlier offsets stay valid.
function wrapSpans(line: string, spans: readonly Span[], mark: Mark): string {
  return spans
    .filter((s) => s.start < s.end)
    .reduceRight((out, s) => out.slice(0, s.start) + mark.on + out.slice(s.start, s.end) + mark.off + out.slice(s.end), line);
}
