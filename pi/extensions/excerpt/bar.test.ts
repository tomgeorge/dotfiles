import assert from "node:assert/strict";
import { test } from "node:test";
// Installs stand-ins for Pi's packages; bar.ts imports pi-tui, so it's loaded after.
import "../test-support/fake-pi.ts";
import { flatten } from "../md-textobjects/cursor.ts";
import { outline } from "../md-textobjects/outline.ts";
import { testMarked } from "../md-textobjects/test-marked.ts";

const { barComponent, treeRows } = await import("./bar.ts");

const SRC = `## Results

- An item with italics. And a second sentence.
- Another item.`;

const Marked = await testMarked();
const entries = flatten(outline(SRC, (s) => new Marked().lexer(s)));

function open(tree = entries) {
  const selected: string[] = [];
  const bar = barComponent({
    entries: tree,
    paint: { accent: (s) => `<${s}>`, dim: (s) => s },
    keys: { matches: () => false },
    select: (node) => selected.push(node.kind),
    done: () => {},
  });
  return { bar, selected };
}

test("shows the whole tree of types, the selection marked and each key beside its target", () => {
  const { bar } = open();
  for (const key of ["j", "l", "j"]) bar.handleInput(key);
  assert.deepEqual(bar.render(60), [
    "─".repeat(60),
    "  message",
    "  └─ section",
    "     ├─ heading",
    "<h>    └─ list",
    "<k>       ├─ item",
    "        │  ├─ sentence",
    "        │  └─ sentence",
    "<▶       └─ item>",
    "<l>          └─ sentence",
    " hjkl move · y copy · ⏎ quote · esc",
  ]);
});

test("a tall tree shows the rows around the selection", () => {
  const tall = flatten(outline(Array.from({ length: 20 }, (_, i) => `Para ${i}.`).join("\n\n"), (s) => new Marked().lexer(s)));
  assert.equal(treeRows(tall).length, 41, "message, then a paragraph and its sentence for each of 20");
  const { bar } = open(tall);
  for (let i = 0; i < 10; i++) bar.handleInput("j");
  const tree = bar.render(60).slice(1, -1);
  assert.equal(tree.length, 13);
  assert.deepEqual([tree[0], tree.at(-1)], ["<h> …", "  …"], "cut off above and below; h goes up to the reply, above the window");
  assert.equal(tree.filter((row) => row.startsWith("<▶")).length, 1, "the selection is in view");
});

test("a key with nowhere to go leaves the selection alone", () => {
  const { bar, selected } = open();
  bar.handleInput("k");
  assert.deepEqual(selected, ["heading"], "only the first selection; k from the first block stays put");
});
