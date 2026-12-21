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

// j/k step between nodes at the same depth class, so "next sentence" crosses
// paragraphs and "next block" crosses sections.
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
};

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
  const at = entries.findIndex((e) => LEVEL[e.node.kind] === LEVEL.paragraph);
  return { at: Math.max(0, at), below: [] };
}

export function step(entries: readonly Entry[], cursor: Cursor, direction: 1 | -1): Cursor {
  const level = LEVEL[entries[cursor.at].node.kind];
  for (let i = cursor.at + direction; i >= 0 && i < entries.length; i += direction) {
    if (LEVEL[entries[i].node.kind] === level) return { at: i, below: [] };
  }
  return cursor;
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
  // In preorder a node's first child, when it has one, comes right after it.
  while (entries[at + 1]?.parent === at) {
    at += 1;
    if (!sameSpan(entries[at].node, here)) return { at, below: [] };
  }
  return cursor;
}

function sameSpan(a: Node, b: Node): boolean {
  return a.start === b.start && a.end === b.end;
}
