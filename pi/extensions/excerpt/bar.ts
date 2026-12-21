// The key bar that stands in for the editor while picking. The selection itself
// is drawn in the transcript; the bar shows the reply's whole tree of node
// types, with the selection marked and each key beside the row it moves to.

import { truncateToWidth } from "@earendil-works/pi-tui";
import { first, moves, type Cursor, type Entry, type Move } from "../md-textobjects/cursor.ts";
import type { Node } from "../md-textobjects/outline.ts";

export type Picked = { action: "quote" | "copy"; node: Node } | undefined;

type Paint = { accent(s: string): string; dim(s: string): string };
type KeyId = "tui.select.up" | "tui.select.down" | "tui.select.confirm" | "tui.select.cancel";
type Keys = { matches(data: string, id: KeyId): boolean };

export interface BarOptions {
  entries: readonly Entry[];
  paint: Paint;
  keys: Keys;
  /** Draws the selection; called once at the start and after every move. */
  select(node: Node): void;
  /** Ends picking with the chosen node, or undefined on cancel. */
  done(picked: Picked): void;
}

// The keys for each move, in the order the bar lists them.
const MOVE_KEYS: readonly { move: Move; key: string; keys: readonly string[]; id?: KeyId }[] = [
  { move: "out", key: "h", keys: ["h", "+"] },
  { move: "in", key: "l", keys: ["l", "-"] },
  { move: "next", key: "j", keys: ["j"], id: "tui.select.down" },
  { move: "prev", key: "k", keys: ["k"], id: "tui.select.up" },
];
const HINT = " hjkl move · y copy · ⏎ quote · esc";
// A taller tree shows this many rows around the selection, so the bar stays short.
const MAX_TREE_ROWS = 13;

export function barComponent(o: BarOptions) {
  let cursor: Cursor = first(o.entries);
  const node = () => o.entries[cursor.at].node;
  const move = (next: Cursor | undefined) => {
    if (!next) return;
    cursor = next;
    o.select(node());
  };
  o.select(node());
  const rows = treeRows(o.entries);

  return {
    render(width: number): string[] {
      const fit = (s: string) => truncateToWidth(s, width);
      return [o.paint.dim("─".repeat(width)), ...window(o, rows, cursor), o.paint.dim(HINT)].map(fit);
    },
    handleInput(data: string) {
      const bound = MOVE_KEYS.find(({ keys, id }) => keys.includes(data) || (id !== undefined && o.keys.matches(data, id)));
      if (bound) move(moves(o.entries, cursor)[bound.move]);
      else if (data === "y") o.done({ action: "copy", node: node() });
      else if (o.keys.matches(data, "tui.select.confirm")) o.done({ action: "quote", node: node() });
      else if (data === "q" || o.keys.matches(data, "tui.select.cancel")) o.done(undefined);
    },
    invalidate() {},
  };
}

/** One row per entry: its type, after branch lines that show where it hangs in the tree. */
export function treeRows(entries: readonly Entry[]): string[] {
  const lastChild = new Map<number | undefined, number>();
  entries.forEach((e, i) => lastChild.set(e.parent, i));
  const isLast = (i: number) => lastChild.get(entries[i].parent) === i;
  const branches: string[] = [];
  return entries.map((e, i) => {
    // An entry's branches are its parent's, plus the parent's own continuation.
    const parent = e.parent;
    const above = parent === undefined ? "" : `${branches[parent]}${entries[parent].parent === undefined ? "" : isLast(parent) ? "   " : "│  "}`;
    branches[i] = above;
    const own = parent === undefined ? "" : isLast(i) ? "└─ " : "├─ ";
    return `${above}${own}${e.node.kind}`;
  });
}

/**
 * The rows around the selection, with the selection marked and each key beside
 * the row it moves to. Where rows are cut off, a "…" row carries the keys that
 * move past it.
 */
function window(o: BarOptions, rows: readonly string[], cursor: Cursor): string[] {
  const at = cursor.at;
  const start = Math.max(0, Math.min(at - Math.floor(MAX_TREE_ROWS / 2), rows.length - MAX_TREE_ROWS));
  const end = Math.min(rows.length, start + MAX_TREE_ROWS);
  const cutAbove = start > 0;
  const cutBelow = end < rows.length;
  const targets = moves(o.entries, cursor);
  // Keys whose target row satisfies `where`, so one row can carry several.
  const keys = (where: (row: number) => boolean) =>
    MOVE_KEYS.flatMap(({ move, key }) => {
      const to = targets[move]?.at;
      return to !== undefined && where(to) ? [key] : [];
    }).join("");
  const gutter = (k: string) => (k ? `${o.paint.accent(k)}${" ".repeat(Math.max(1, 2 - k.length))}` : "  ");
  return rows.slice(start, end).map((row, k) => {
    const i = start + k;
    // A cut-off row stands for everything beyond it, its own row included.
    if (k === 0 && cutAbove) return `${gutter(keys((t) => t <= i))}${o.paint.dim("…")}`;
    if (i === end - 1 && cutBelow) return `${gutter(keys((t) => t >= i))}${o.paint.dim("…")}`;
    if (i === at) return o.paint.accent(`▶ ${row}`);
    return `${gutter(keys((t) => t === i))}${row}`;
  });
}
