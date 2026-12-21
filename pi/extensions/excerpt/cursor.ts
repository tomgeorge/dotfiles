// Moves a selection over an outline the way tree-sitter textobjects do: siblings
// in document order, out to the enclosing node, and back in.

import type { Kind, Node } from "./outline.ts";

/** One node in document (preorder) order, with its parent's index. */
export interface Entry {
  readonly node: Node;
  readonly parent: number | undefined;
}

/** The selected entry, and the entries expanded out of, so shrinking retraces them. */
export interface Cursor {
  readonly at: number;
  readonly below: readonly number[];
}

// j/k step between nodes at the same depth class, so "next item" crosses lists
// and "next block" crosses sections.
const LEVEL: Record<Kind, number> = {
  message: 0,
  section: 1,
  heading: 2,
  paragraph: 2,
  list: 2,
  table: 2,
  code: 2,
  blockquote: 2,
  item: 3,
  row: 3,
  line: 3,
  sentence: 4,
  cell: 5,
};

// The first level below sections: headings, paragraphs, lists, tables, code, and quotes.
const BLOCK = LEVEL.paragraph;

// The reading units: sentences, and the rows and code lines that hold no
// sentences. They step through each other in reading order, so moving
// sentence by sentence doesn't skip a table.
const UNITS: ReadonlySet<Kind> = new Set(["sentence", "row", "line"]);

export function flatten(root: Node): Entry[] {
  const entries: Entry[] = [];
  const visit = (node: Node, parent: number | undefined): void => {
    const at = entries.push({ node, parent }) - 1;
    for (const child of node.children) visit(child, at);
  };
  visit(root, undefined);
  return entries;
}

/** Starts on the first block, or the root when there are none. */
export function first(entries: readonly Entry[]): Cursor {
  const at = entries.findIndex((e) => LEVEL[e.node.kind] === BLOCK);
  return { at: Math.max(0, at), below: [] };
}

/**
 * The next or previous node like this one, in document order. Forward skips
 * the node's own descendants and backward its ancestors, so j from a list
 * moves past the list, not into the paragraphs of its items.
 */
export function step(entries: readonly Entry[], cursor: Cursor, direction: 1 | -1): Cursor {
  const kind = entries[cursor.at].node.kind;
  const isPeer = (k: Kind) => (UNITS.has(kind) ? UNITS.has(k) : LEVEL[k] === LEVEL[kind]);
  for (let i = cursor.at + direction; i >= 0 && i < entries.length; i += direction) {
    if (isPeer(entries[i].node.kind) && !isAncestor(entries, i, cursor.at) && !isAncestor(entries, cursor.at, i)) {
      return { at: i, below: [] };
    }
  }
  return cursor;
}

function isAncestor(entries: readonly Entry[], ancestor: number, of: number): boolean {
  for (let p = entries[of].parent; p !== undefined; p = entries[p].parent) if (p === ancestor) return true;
  return false;
}

// In preorder a node's first child, when it has one, comes right after it.
function hasChildren(entries: readonly Entry[], at: number): boolean {
  return entries[at + 1]?.parent === at;
}

/** Out to the nearest ancestor that covers more text. */
export function expand(entries: readonly Entry[], cursor: Cursor): Cursor {
  const here = entries[cursor.at].node;
  let parent = entries[cursor.at].parent;
  while (parent !== undefined && sameSpan(entries[parent].node, here)) parent = entries[parent].parent;
  return parent === undefined ? cursor : { at: parent, below: [...cursor.below, cursor.at] };
}

/** Back to the node expanded from, else in to the first child that covers less text. */
export function shrink(entries: readonly Entry[], cursor: Cursor): Cursor {
  const back = cursor.below.at(-1);
  if (back !== undefined) return { at: back, below: cursor.below.slice(0, -1) };
  const here = entries[cursor.at].node;
  let at = cursor.at;
  while (hasChildren(entries, at)) {
    at += 1;
    if (!sameSpan(entries[at].node, here)) return { at, below: [] };
  }
  return cursor;
}

function sameSpan(a: Node, b: Node): boolean {
  return a.start === b.start && a.end === b.end;
}

export type Move = "out" | "in" | "next" | "prev";

/** Where each move goes from here, or undefined where it would stay put. */
export function moves(entries: readonly Entry[], cursor: Cursor): Record<Move, Cursor | undefined> {
  const to = (next: Cursor) => (next.at === cursor.at ? undefined : next);
  return {
    out: to(expand(entries, cursor)),
    in: to(shrink(entries, cursor)),
    next: to(step(entries, cursor, 1)),
    prev: to(step(entries, cursor, -1)),
  };
}
