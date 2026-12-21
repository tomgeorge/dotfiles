// Builds a selectable tree over a reply's raw Markdown, shaped like
// tree-sitter-markdown's: sections, blocks, list items and block quotes that
// hold blocks of their own, table rows and cells, code lines, and sentences.
// Every node is a [start, end) span of the source, so the view can highlight
// it and the quote can copy it verbatim.

import type { Token, Tokens } from "@earendil-works/pi-tui";
import { cells } from "./table.ts";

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
  | "cell"
  | "line"
  | "sentence";

export interface Node {
  readonly kind: Kind;
  readonly start: number;
  readonly end: number;
  readonly children: readonly Node[];
}

export type Lex = (src: string) => readonly Token[];

/**
 * The text a container's blocks are lexed from, with its `>` markers or list
 * indentation removed, and the source offset of each of its characters.
 */
interface View {
  readonly text: string;
  source(i: number): number;
}

type Range = { start: number; end: number };

// A heading's depth travels with its node until sections are nested.
type Block = { node: Node; depth: number | undefined };

export function outline(src: string, lex: Lex): Node {
  return { kind: "message", start: 0, end: src.length, children: blocks({ text: src, source: (i) => i }, lex) };
}

/**
 * The text a node stands for: sentences lose their soft line breaks and the
 * quote markers or indentation that start their lines; the rest is the raw source.
 */
export function textOf(src: string, node: Node): string {
  const raw = src.slice(node.start, node.end);
  return node.kind === "sentence" ? raw.replace(/\n\s*(?:>\s?)*/g, " ").replace(/\s+/g, " ") : raw;
}

function blocks(view: View, lex: Lex): Node[] {
  const found = locate(view.text, lex(view.text)).flatMap(({ token, start }) => {
    const node = block(view, lex, token, start);
    if (!node) return [];
    return [{ node, depth: token.type === "heading" ? (token as Tokens.Heading).depth : undefined }];
  });
  return nest(found);
}

// Block tokens' raw text tiles the text they were lexed from, so a running offset finds each one.
function locate(text: string, tokens: readonly Token[]): { token: Token; start: number }[] {
  const found: { token: Token; start: number }[] = [];
  let offset = 0;
  for (const token of tokens) {
    const start = text.indexOf(token.raw, offset);
    if (start === -1) continue;
    found.push({ token, start });
    offset = start + token.raw.length;
  }
  return found;
}

function block(view: View, lex: Lex, token: Token, start: number): Node | undefined {
  const end = trimEnd(view.text, start, start + token.raw.length);
  const node = (kind: Kind, children: readonly Node[] = []): Node => ({ kind, ...toSource(view, { start, end }), children });
  const at = (kind: Kind, r: Range, children: readonly Node[] = []): Node => ({ kind, ...toSource(view, r), children });
  switch (token.type) {
    case "heading":
      return node("heading");
    case "paragraph":
      return node("paragraph", sentences(view, { start, end }));
    case "blockquote":
      return node("blockquote", container(strip(view, { start, end }, quoteMarker), lex));
    case "list":
      return node("list", items(view, lex, (token as Tokens.List).items, start));
    case "table":
      // Line 1 is the |---| separator: nothing to quote.
      return node(
        "table",
        lines(view.text, { start, end })
          .filter((_, i) => i !== 1)
          .map((row) => {
            const line = view.text.slice(row.start, row.end);
            return at("row", row, cells(line).map((c) => at("cell", { start: row.start + c.start, end: row.start + c.end })));
          }),
      );
    case "code": {
      const all = lines(view.text, { start, end });
      const fenced = /^\s*(```|~~~)/.test(token.raw);
      return node("code", (fenced ? all.slice(1, -1) : all).map((l) => at("line", l)));
    }
    default:
      // space, hr, html, def: nothing worth quoting.
      return undefined;
  }
}

function items(view: View, lex: Lex, list: readonly Tokens.ListItem[], from: number): Node[] {
  const found: Node[] = [];
  let offset = from;
  for (const item of list) {
    const start = view.text.indexOf(item.raw, offset);
    if (start === -1) continue;
    offset = start + item.raw.length;
    const end = trimEnd(view.text, start, offset);
    const marker = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/.exec(item.raw)?.[0].length ?? 0;
    // Continuation lines are indented to the item's content; strip up to that much.
    const indent = (line: string, i: number) => (i === 0 ? marker : Math.min(marker, line.length - line.trimStart().length));
    found.push({ kind: "item", ...toSource(view, { start, end }), children: container(strip(view, { start, end }, indent), lex) });
  }
  return found;
}

/** A container's blocks; one lone paragraph gives way to its sentences, as a tight list item reads. */
function container(view: View, lex: Lex): Node[] {
  const children = blocks(view, lex);
  const only = children.length === 1 ? children[0] : undefined;
  return only?.kind === "paragraph" ? [...only.children] : children;
}

function quoteMarker(line: string): number {
  return /^ {0,3}>[ \t]?/.exec(line)?.[0].length ?? 0;
}

/** A view of `range` with `prefix(line, i)` characters removed from the start of each line. */
function strip(view: View, range: Range, prefix: (line: string, i: number) => number): View {
  let text = "";
  const map: number[] = [];
  let lineStart = range.start;
  view.text
    .slice(range.start, range.end)
    .split("\n")
    .forEach((line, i) => {
      const cut = Math.min(prefix(line, i), line.length);
      if (i > 0) {
        map.push(view.source(lineStart - 1));
        text += "\n";
      }
      for (let k = cut; k < line.length; k++) map.push(view.source(lineStart + k));
      text += line.slice(cut);
      lineStart += line.length + 1;
    });
  return { text, source: (i) => map[i] ?? view.source(range.end) };
}

const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });

function sentences(view: View, range: Range): Node[] {
  // The segmenter ends a sentence at every newline; soft wraps aren't sentence
  // ends. A space keeps the length, so offsets still match.
  const text = view.text.slice(range.start, range.end).replaceAll("\n", " ");
  return [...segmenter.segment(text)].flatMap(({ segment, index }) => {
    const start = range.start + index + (segment.length - segment.trimStart().length);
    const end = range.start + index + segment.trimEnd().length;
    return end > start ? [{ kind: "sentence" as const, ...toSource(view, { start, end }), children: [] }] : [];
  });
}

/** Non-blank lines of `range` in `text`, without trailing whitespace. */
function lines(text: string, range: Range): Range[] {
  const found: Range[] = [];
  let start = range.start;
  for (const line of text.slice(range.start, range.end).split("\n")) {
    if (line.trim()) found.push({ start, end: start + line.trimEnd().length });
    start += line.length + 1;
  }
  return found;
}

function toSource(view: View, r: Range): Range {
  return r.end > r.start ? { start: view.source(r.start), end: view.source(r.end - 1) + 1 } : { start: view.source(r.start), end: view.source(r.start) };
}

function trimEnd(text: string, start: number, end: number): number {
  return start + text.slice(start, end).trimEnd().length;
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
