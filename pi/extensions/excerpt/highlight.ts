// Marks a span of Markdown with terminal styling while keeping it valid Markdown:
// each line is wrapped on its own, after any list marker, heading hashes, quote
// marker, or table pipe, so the renderer still sees the same structure.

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
const PREFIX = /^\s*(?:(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?|#{1,6}\s+|>\s?|\|\s*)*/;
// Fences and table separators are syntax, and styling them breaks the block.
const STRUCTURAL = /^\s*(?:```|~~~|\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$)/;

export function highlight(src: string, sel: Span, mark: Mark): string {
  let start = 0;
  return src
    .split("\n")
    .map((line) => {
      const lineStart = start;
      start += line.length + 1;
      const from = Math.max(sel.start, lineStart) - lineStart;
      const to = Math.min(sel.end, lineStart + line.length) - lineStart;
      if (from >= to || STRUCTURAL.test(line)) return line;
      const a = Math.max(from, PREFIX.exec(line)?.[0].length ?? 0);
      if (a >= to) return line;
      return line.slice(0, a) + mark.on + line.slice(a, to) + mark.off + line.slice(to);
    })
    .join("\n");
}
