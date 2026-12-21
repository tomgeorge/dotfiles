// Builds a selectable tree over a reply's raw Markdown, shaped like
// tree-sitter-markdown's: sections, blocks, list items and block quotes that
// hold blocks of their own, table rows and cells, code lines, and sentences.
// Every node is a [start, end) span of the source, so the view can highlight
// it and the quote can copy it verbatim.

import type { Token, Tokens } from "@earendil-works/pi-tui";
import { cells, closesFence, FENCE, LIST_MARKER, QUOTE_MARKER } from "./syntax.ts";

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

type Range = { readonly start: number; readonly end: number };

// A heading's depth travels with its node until sections are nested.
type Block = { readonly node: Node; readonly depth: number | undefined };

const ITEM_MARKER = new RegExp(String.raw`^\s*${LIST_MARKER}`);
const QUOTE_LINE_MARKER = new RegExp(String.raw`^ {0,3}${QUOTE_MARKER}`);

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
  return nest(locate(view.text, lex(view.text)).flatMap(({ token, start }) => block(view, lex, token, start) ?? []));
}

/**
 * Each token with its offset in `text`, searching from `from`. Tokens' raw text
 * tiles the text they were lexed from, so a running offset finds each one. A
 * token whose raw text isn't there (marked drops link definitions from the
 * stream, but other tokens keep their text) is skipped.
 */
function locate<T extends { readonly raw: string }>(text: string, tokens: readonly T[], from = 0): { token: T; start: number }[] {
  const found: { token: T; start: number }[] = [];
  let offset = from;
  for (const token of tokens) {
    const start = text.indexOf(token.raw, offset);
    if (start === -1) continue;
    found.push({ token, start });
    offset = start + token.raw.length;
  }
  return found;
}

function block(view: View, lex: Lex, token: Token, start: number): Block | undefined {
  const range = { start, end: trimEnd(view.text, start, start + token.raw.length) };
  const at = (kind: Kind, children: readonly Node[] = []): Block => ({ node: node(view, kind, range, children), depth: undefined });
  switch (token.type) {
    case "heading":
      return { node: node(view, "heading", range), depth: (token as Tokens.Heading).depth };
    case "paragraph":
      return at("paragraph", sentences(view, range));
    case "blockquote":
      return at("blockquote", container(strip(view, range, (line) => QUOTE_LINE_MARKER.exec(line)?.[0].length ?? 0), lex));
    case "list":
      return at("list", items(view, lex, (token as Tokens.List).items, start));
    case "table":
      return at("table", rows(view, range));
    case "code":
      return at("code", codeLines(view, range).map((l) => node(view, "line", l)));
    default:
      // space, hr, html, def: nothing worth quoting.
      return undefined;
  }
}

function node(view: View, kind: Kind, range: Range, children: readonly Node[] = []): Node {
  return { kind, ...toSource(view, range), children };
}

function items(view: View, lex: Lex, list: readonly Tokens.ListItem[], from: number): Node[] {
  return locate(view.text, list, from).map(({ token: item, start }) => {
    const range = { start, end: trimEnd(view.text, start, start + item.raw.length) };
    // The marker is on the first line; the content may start on the next.
    const marker = ITEM_MARKER.exec(item.raw.split("\n", 1)[0])?.[0].length ?? 0;
    // Continuation lines are indented to the item's content; strip up to that much.
    const inner = strip(view, range, (line, i) => (i === 0 ? marker : Math.min(marker, line.length - line.trimStart().length)));
    // Stripping nothing would lex the same item again, forever.
    const children = inner.text === view.text.slice(range.start, range.end) ? [] : container(inner, lex);
    return node(view, "item", range, children);
  });
}

/** A table's rows and their cells, without the |---| separator row. */
function rows(view: View, range: Range): Node[] {
  // A table's delimiter row is always its second line; matching it by pattern
  // would also drop a data row of dashes, like "| - | - |".
  return lines(view.text, range)
    .filter((_, i) => i !== 1)
    .map((row) => {
      const line = view.text.slice(row.start, row.end);
      const cellNodes = cells(line).map((c) => node(view, "cell", { start: row.start + c.start, end: row.start + c.end }));
      return node(view, "row", row, cellNodes);
    });
}

/** A code block's lines, without its fences. An unclosed fence runs to the end of the block. */
function codeLines(view: View, range: Range): Range[] {
  const all = lines(view.text, range);
  const opening = FENCE.exec(view.text.slice(all[0]?.start ?? 0, all[0]?.end ?? 0));
  if (!opening) return all;
  const last = all.at(-1);
  const closed = all.length > 1 && last !== undefined && closesFence(view.text.slice(last.start, last.end), opening[1]);
  return all.slice(1, closed ? -1 : undefined);
}

/** A container's blocks; one lone paragraph gives way to its sentences, as a tight list item reads. */
function container(view: View, lex: Lex): Node[] {
  const children = blocks(view, lex);
  const only = children.length === 1 ? children[0] : undefined;
  return only?.kind === "paragraph" ? [...only.children] : children;
}

/** A view of `range` with `prefix(line, i)` characters removed from the start of each line. */
function strip(view: View, range: Range, prefix: (line: string, i: number) => number): View {
  let text = "";
  const map: number[] = [];
  let lineStart = range.start;
  for (const [i, line] of view.text.slice(range.start, range.end).split("\n").entries()) {
    const cut = Math.min(prefix(line, i), line.length);
    if (i > 0) {
      map.push(view.source(lineStart - 1));
      text += "\n";
    }
    for (let k = cut; k < line.length; k++) map.push(view.source(lineStart + k));
    text += line.slice(cut);
    lineStart += line.length + 1;
  }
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
