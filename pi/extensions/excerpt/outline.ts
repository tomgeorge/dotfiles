// Builds a selectable tree over a reply's raw Markdown: sections, blocks,
// their parts (list items, table rows, code lines), and sentences. Every node
// is a [start, end) span of the source, so the view can highlight it and the
// quote can copy it verbatim.

import type { Token, Tokens } from "@earendil-works/pi-tui";

export type Kind =
  | "message"
  | "section"
  | "heading"
  | "paragraph"
  | "list"
  | "table"
  | "code"
  | "blockquote"
  | "item"
  | "row"
  | "line"
  | "sentence";

export interface Node {
  readonly kind: Kind;
  readonly start: number;
  readonly end: number;
  readonly children: readonly Node[];
}

export type Lex = (src: string) => readonly Token[];

// A heading's depth travels with its node until sections are nested.
type Block = { node: Node; depth: number | undefined };

export function outline(src: string, lex: Lex): Node {
  const blocks = locate(src, lex(src)).flatMap(({ token, start }) => {
    const node = block(src, token, start);
    if (!node) return [];
    return [{ node, depth: token.type === "heading" ? (token as Tokens.Heading).depth : undefined }];
  });
  return { kind: "message", start: 0, end: src.length, children: nest(blocks) };
}

/** The text a node stands for: sentences lose their soft line breaks; the rest is the raw source. */
export function textOf(src: string, node: Node): string {
  const raw = src.slice(node.start, node.end);
  return node.kind === "sentence" ? raw.replace(/\s+/g, " ") : raw;
}

// Block tokens' raw text tiles the source in order, so a running offset finds each one.
function locate(src: string, tokens: readonly Token[]): { token: Token; start: number }[] {
  const found: { token: Token; start: number }[] = [];
  let offset = 0;
  for (const token of tokens) {
    const start = src.indexOf(token.raw, offset);
    if (start === -1) continue;
    found.push({ token, start });
    offset = start + token.raw.length;
  }
  return found;
}

function block(src: string, token: Token, start: number): Node | undefined {
  const end = trimEnd(src, start, start + token.raw.length);
  const node = (kind: Kind, children: readonly Node[] = []): Node => ({ kind, start, end, children });
  switch (token.type) {
    case "heading":
      return node("heading");
    case "paragraph":
    case "blockquote":
      return node(token.type, sentences(src, start, end));
    case "list":
      return node("list", items(src, (token as Tokens.List).items, start));
    case "table":
      // Line 1 is the |---| separator: nothing to quote.
      return node("table", lines(src, start, end).filter((_, i) => i !== 1).map((l) => ({ ...l, kind: "row" })));
    case "code": {
      const all = lines(src, start, end);
      const fenced = /^\s*(```|~~~)/.test(token.raw);
      return node("code", (fenced ? all.slice(1, -1) : all).map((l) => ({ ...l, kind: "line" })));
    }
    default:
      // space, hr, html, def: nothing worth quoting.
      return undefined;
  }
}

// shortcut: a nested list stays part of its item's text and sentences; parse
// item.tokens if nested lists need their own items.
function items(src: string, list: readonly Tokens.ListItem[], from: number): Node[] {
  const found: Node[] = [];
  let offset = from;
  for (const item of list) {
    const start = src.indexOf(item.raw, offset);
    if (start === -1) continue;
    offset = start + item.raw.length;
    const end = trimEnd(src, start, offset);
    const marker = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/.exec(item.raw)?.[0].length ?? 0;
    found.push({ kind: "item", start, end, children: sentences(src, start + marker, end) });
  }
  return found;
}

const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });

function sentences(src: string, start: number, end: number): Node[] {
  // The segmenter ends a sentence at every newline; soft wraps aren't sentence
  // ends. A space keeps the length, so offsets still match the source.
  return [...segmenter.segment(src.slice(start, end).replaceAll("\n", " "))].flatMap(({ segment, index }) => {
    const lead = segment.length - segment.trimStart().length;
    const s = start + index + lead;
    const e = start + index + segment.trimEnd().length;
    return e > s ? [{ kind: "sentence" as const, start: s, end: e, children: [] }] : [];
  });
}

/** Non-blank lines of [start, end) as spans. */
function lines(src: string, start: number, end: number): Node[] {
  const found: Node[] = [];
  let s = start;
  for (const line of src.slice(start, end).split("\n")) {
    if (line.trim()) found.push({ kind: "line", start: s, end: s + line.trimEnd().length, children: [] });
    s += line.length + 1;
  }
  return found;
}

function trimEnd(src: string, start: number, end: number): number {
  return start + src.slice(start, end).trimEnd().length;
}

// A heading owns the blocks after it up to the next heading of the same or higher level.
function nest(blocks: readonly Block[]): Node[] {
  const out: Node[] = [];
  let i = 0;
  while (i < blocks.length) {
    const { node, depth } = blocks[i];
    if (depth === undefined) {
      out.push(node);
      i++;
      continue;
    }
    let j = i + 1;
    while (j < blocks.length && !isHeadingAtMost(blocks[j], depth)) j++;
    const body = nest(blocks.slice(i + 1, j));
    const end = body.at(-1)?.end ?? node.end;
    out.push({ kind: "section", start: node.start, end, children: [node, ...body] });
    i = j;
  }
  return out;
}

function isHeadingAtMost(b: Block, depth: number): boolean {
  return b.depth !== undefined && b.depth <= depth;
}
