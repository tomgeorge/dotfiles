// The key bar that stands in for the editor while picking. The selection itself
// is drawn in the transcript; the bar only owns the keys and names what's selected.

import { truncateToWidth } from "@earendil-works/pi-tui";
import { expand, first, shrink, step, type Cursor, type Entry } from "../md-textobjects/cursor.ts";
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

const HINT = "j/k next·prev  h/l out·in  y copy  enter quote  esc cancel";

export function barComponent(o: BarOptions) {
  let cursor: Cursor = first(o.entries);
  const node = () => o.entries[cursor.at].node;
  const move = (next: Cursor) => {
    cursor = next;
    o.select(node());
  };
  o.select(node());

  return {
    render(width: number): string[] {
      const label = ` excerpt · ${node().kind}  `;
      return [o.paint.dim("─".repeat(width)), truncateToWidth(o.paint.accent(label) + o.paint.dim(HINT), width)];
    },
    handleInput(data: string) {
      if (data === "j" || o.keys.matches(data, "tui.select.down")) move(step(o.entries, cursor, 1));
      else if (data === "k" || o.keys.matches(data, "tui.select.up")) move(step(o.entries, cursor, -1));
      else if (data === "h" || data === "+") move(expand(o.entries, cursor));
      else if (data === "l" || data === "-") move(shrink(o.entries, cursor));
      else if (data === "y") o.done({ action: "copy", node: node() });
      else if (o.keys.matches(data, "tui.select.confirm")) o.done({ action: "quote", node: node() });
      else if (data === "q" || o.keys.matches(data, "tui.select.cancel")) o.done(undefined);
    },
    invalidate() {},
  };
}
