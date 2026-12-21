import { cells, TABLE_SEPARATOR } from "../md-textobjects/table.ts";

// Marks a span of Markdown with terminal styling while keeping it the same
// Markdown: each line is wrapped on its own, after any list marker, heading
// hashes, or quote marker; table rows are wrapped cell by cell; and no mark
// touches an emphasis or code delimiter, whose meaning depends on its neighbors.
// A fenced code block with a marked line loses its language: syntax
// highlighters split the marks' escape codes into tokens and print them as text.

export interface Span {
  readonly start: number;
  readonly end: number;
}

export interface Mark {
  readonly on: string;
  readonly off: string;
}

const PREFIX = /^\s*(?:(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?|#{1,6}\s+|>\s?)*/;
const prefixLength = (line: string) => PREFIX.exec(line)?.[0].length ?? 0;
// A code line's prefix is only its container's: quote markers and indentation.
// "# " or "- " there is code.
const CODE_PREFIX = /^\s*(?:>\s?)*\s*/;
const codePrefixLength = (line: string) => CODE_PREFIX.exec(line)?.[0].length ?? 0;
// A fence line, inside any quote markers and indentation: its run of
// backticks or tildes, then the info string (the language).
const FENCE = /^\s*(?:>\s?)*\s*(`{3,}|~{3,})(.*)$/;
// A mark ends in a letter ("\x1b[7m"); next to one of these it would change
// whether the delimiter opens or closes, as in "_italic_".
const DELIMITERS = "*_~`";

export function highlight(src: string, sel: Span, mark: Mark): string {
  const lines = src.split("\n");
  const fences = fenceOpenings(lines);
  const tableRows = tableLines(lines, fences);
  const plainFences = new Set<number>();
  let start = 0;
  const marked = lines.map((line, i) => {
    const lineStart = start;
    start += line.length + 1;
    const from = Math.max(sel.start, lineStart) - lineStart;
    const to = Math.min(sel.end, lineStart + line.length) - lineStart;
    if (from >= to) return line;
    const fence = fences[i];
    if (fence !== undefined) {
      // A code line: everything after its container prefix is code, delimiters included.
      const span = clip({ start: codePrefixLength(line), end: line.length }, from, to);
      if (span.start >= span.end) return line;
      plainFences.add(fence);
      return wrapSpans(line, [span], mark);
    }
    // Syntax checks look past the line's quote and list markers, so they hold inside containers.
    const prefix = prefixLength(line);
    const body = line.slice(prefix);
    if (FENCE.test(line) || TABLE_SEPARATOR.test(body)) return line;
    const spans = tableRows.has(i)
      ? cells(body).map((c) => clip({ start: prefix + c.start, end: prefix + c.end }, from, to))
      : [clip({ start: prefix, end: line.length }, from, to)];
    return wrapSpans(line, spans.map((s) => insideDelimiters(line, s)), mark);
  });
  return marked.map((line, i) => (plainFences.has(i) ? withoutLanguage(line) : line)).join("\n");
}

/**
 * For each line inside a fenced code block, the index of the block's opening
 * fence line. Fences and lines outside code map to undefined.
 */
function fenceOpenings(lines: readonly string[]): (number | undefined)[] {
  const openings: (number | undefined)[] = [];
  let open: { at: number; run: string } | undefined;
  lines.forEach((line, i) => {
    const fence = FENCE.exec(line);
    if (!open) {
      if (fence) open = { at: i, run: fence[1] };
    } else if (fence && fence[1][0] === open.run[0] && fence[1].length >= open.run.length && !fence[2].trim()) {
      open = undefined;
    } else {
      openings[i] = open.at;
    }
  });
  return openings;
}

function withoutLanguage(line: string): string {
  const fence = FENCE.exec(line);
  return fence ? line.slice(0, line.length - fence[2].length) : line;
}

/** Indexes of lines in a table: runs of lines with a pipe that include a separator row, outside code. */
function tableLines(lines: readonly string[], fences: readonly (number | undefined)[]): Set<number> {
  const rows = new Set<number>();
  let run: number[] = [];
  const close = () => {
    if (run.some((i) => TABLE_SEPARATOR.test(lines[i].slice(prefixLength(lines[i]))))) run.forEach((i) => rows.add(i));
    run = [];
  };
  lines.forEach((line, i) => (line.includes("|") && fences[i] === undefined ? run.push(i) : close()));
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
