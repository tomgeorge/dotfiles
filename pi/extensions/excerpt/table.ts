// Table syntax shared by the outline (rows and cells to select) and the
// highlight (cells to mark one by one).

export const TABLE_SEPARATOR = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

/**
 * Each cell's content between unescaped pipes, without its padding, as
 * offsets into `line`. The line's ends count as edges too, for rows written
 * without outer pipes; the empty "cells" outside outer pipes are dropped.
 */
export function cells(line: string): { start: number; end: number }[] {
  const edges = [-1, ...[...line.matchAll(/(?<!\\)\|/g)].map((m) => m.index), line.length];
  return edges.slice(0, -1).flatMap((pipe, k) => {
    const raw = line.slice(pipe + 1, edges[k + 1]);
    const lead = raw.length - raw.trimStart().length;
    const content = raw.trim();
    return content ? [{ start: pipe + 1 + lead, end: pipe + 1 + lead + content.length }] : [];
  });
}
