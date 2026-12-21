// Markdown syntax the outline and the highlight both need to recognize, so each
// rule is decided in one place.

// A list item's marker and the whitespace after it. An empty item's marker can
// end the line.
export const LIST_MARKER = String.raw`(?:[-*+]|\d+[.)])(?:[ \t]+|$)(?:\[[ xX]\][ \t]+)?`;
// One block quote marker.
export const QUOTE_MARKER = String.raw`>[ \t]?`;
// A fence line, inside any quote markers and indentation: its run of backticks
// or tildes, then the info string (the language).
export const FENCE = new RegExp(String.raw`^\s*(?:${QUOTE_MARKER})*\s*(\`{3,}|~{3,})(.*)$`);
export const TABLE_SEPARATOR = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

/** Whether `line` closes the fenced block that `open`, an opening fence's run, started. */
export function closesFence(line: string, open: string): boolean {
  const fence = FENCE.exec(line);
  return fence !== null && fence[1][0] === open[0] && fence[1].length >= open.length && !fence[2].trim();
}

/**
 * Each non-empty cell's content between unescaped pipes, without its padding,
 * as offsets into `line`. The line's ends count as edges too, for rows written
 * without outer pipes.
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
