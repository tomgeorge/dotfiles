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
const FENCE = /^\s*(?:```|~~~)/;
const TABLE_SEPARATOR = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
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
      if (from >= to || FENCE.test(line) || TABLE_SEPARATOR.test(line)) return line;
      const spans = tableRows.has(i)
        ? cells(line).map((c) => clip(c, from, to))
        : [clip({ start: PREFIX.exec(line)?.[0].length ?? 0, end: line.length }, from, to)];
      return wrapSpans(line, spans.map((s) => insideDelimiters(line, s)), mark);
    })
    .join("\n");
}

/** Indexes of lines in a table: runs of lines with a pipe that include a separator row. */
function tableLines(lines: readonly string[]): Set<number> {
  const rows = new Set<number>();
  let run: number[] = [];
  const close = () => {
    if (run.some((i) => TABLE_SEPARATOR.test(lines[i]))) run.forEach((i) => rows.add(i));
    run = [];
  };
  lines.forEach((line, i) => (line.includes("|") ? run.push(i) : close()));
  close();
  return rows;
}

/**
 * Each cell's content between unescaped pipes, without its padding. The line's
 * ends count as edges too, for rows written without outer pipes; the empty
 * "cells" outside outer pipes are dropped.
 */
function cells(line: string): Span[] {
  const edges = [-1, ...[...line.matchAll(/(?<!\\)\|/g)].map((m) => m.index), line.length];
  return edges.slice(0, -1).flatMap((pipe, k) => {
    const raw = line.slice(pipe + 1, edges[k + 1]);
    const lead = raw.length - raw.trimStart().length;
    const content = raw.trim();
    return content ? [{ start: pipe + 1 + lead, end: pipe + 1 + lead + content.length }] : [];
  });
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
