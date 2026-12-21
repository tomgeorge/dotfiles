import assert from "node:assert/strict";
import { test } from "node:test";
import { expand, first, flatten, moves, shrink, step, type Cursor, type Entry } from "./cursor.ts";
import { outline, textOf, type Lex, type Node } from "./outline.ts";
import { testMarked } from "./test-marked.ts";

const SRC = `Intro paragraph. It has, e.g. an abbreviation. Third!

## 1. Results

The guard added a note. Only the exit code
told them apart.

- notes.txt: blocked. Another sentence.
- config.yaml: allowed.

| Tool | Code |
|------|------|
| grep | 1 |

\`\`\`bash
retry() {
  local n=0
}
\`\`\`

### Sub

Text.

## 2. Tea

> Green tea. Black tea.
`;

const Marked = await testMarked();
const lex: Lex = (src) => new Marked().lexer(src);
const root = outline(SRC, lex);
const entries = flatten(root);
const text = (n: Node) => textOf(SRC, n);
const at = (c: Cursor) => entries[c.at].node;
const find = (kind: Node["kind"], t: string): Cursor => ({
  at: entries.findIndex((e: Entry) => e.node.kind === kind && text(e.node).startsWith(t)),
  below: [],
});

test("headings nest sections by depth", () => {
  const shape = (n: Node): unknown =>
    n.kind === "section" ? { [text(n.children[0])]: n.children.slice(1).map(shape) } : n.kind;
  assert.deepEqual(root.children.map(shape), [
    "paragraph",
    { "## 1. Results": ["paragraph", "list", "table", "code", { "### Sub": ["paragraph"] }] },
    { "## 2. Tea": ["blockquote"] },
  ]);
});

test("paragraphs split into sentences with soft breaks collapsed", () => {
  const para = root.children[1].children[1];
  assert.deepEqual(para.children.map(text), ["The guard added a note.", "Only the exit code told them apart."]);
});

test("list items exclude the marker from their sentences", () => {
  const list = root.children[1].children[2];
  assert.deepEqual(list.children.map(text), ["- notes.txt: blocked. Another sentence.", "- config.yaml: allowed."]);
  assert.deepEqual(list.children[0].children.map(text), ["notes.txt: blocked.", "Another sentence."]);
});

test("block quote sentences leave out the quote markers", () => {
  const src = "> One sentence that\n> wraps. Two.\n> Three.";
  const quote = outline(src, lex).children[0];
  assert.deepEqual(quote.children.map((n) => textOf(src, n)), ["One sentence that wraps.", "Two.", "Three."]);
});

test("table rows skip the separator, code lines skip the fences", () => {
  const [, , , table, code] = root.children[1].children;
  assert.deepEqual(table.children.map(text), ["| Tool | Code |", "| grep | 1 |"]);
  assert.deepEqual(code.children.map(text), ["retry() {", "  local n=0", "}"]);
});

test("j/k step through same-level nodes across parents", () => {
  const second = step(entries, find("sentence", "Third!"), 1);
  assert.equal(text(at(second)), "The guard added a note.");
  assert.equal(text(at(step(entries, find("item", "- config"), 1))), "| Tool | Code |");
  const last = find("sentence", "Black tea.");
  assert.equal(step(entries, last, 1), last, "stays put at the end");
  assert.equal(text(at(first(entries))), text(root.children[0]));
});

test("sentence by sentence, j/k also stops on table rows and code lines", () => {
  const path = (from: Cursor, keys: number, direction: 1 | -1) => {
    const seen: string[] = [];
    let c = from;
    for (let i = 0; i < keys; i++) {
      c = step(entries, c, direction);
      seen.push(text(at(c)));
    }
    return seen;
  };
  assert.deepEqual(path(find("sentence", "config.yaml: allowed."), 4, 1), [
    "| Tool | Code |",
    "| grep | 1 |",
    "retry() {",
    "  local n=0",
  ]);
  assert.deepEqual(path(find("line", "}"), 2, 1), ["Text.", "Green tea."], "skips headings");
  assert.deepEqual(path(find("row", "| Tool"), 1, -1), ["config.yaml: allowed."]);
});

test("expand skips same-span ancestors and shrink retraces", () => {
  const sentence = find("sentence", "Text.");
  const out = expand(entries, sentence);
  assert.equal(at(out).kind, "section", "a one-sentence paragraph has the sentence's span");
  assert.deepEqual(shrink(entries, out), sentence);
  const fresh = { at: out.at, below: [] };
  assert.equal(at(shrink(entries, fresh)).kind, "heading");
  const item = find("item", "- notes");
  assert.equal(text(at(shrink(entries, item))), "notes.txt: blocked.");
  assert.equal(expand(entries, { at: 0, below: [] }).at, 0, "the root has nowhere to go");
});

const NESTED = `> First quoted paragraph. Still first.
>
> Second quoted paragraph.

1. First item, first paragraph.

   First item, second paragraph.

   - Nested one.
   - Nested two.

   \`\`\`sh
   echo hi
   \`\`\`
2. Second item.

| Key | Value |
|-----|-------|
| a | b |
`;

test("block quotes and list items hold blocks of their own, like tree-sitter's", () => {
  const tree = outline(NESTED, lex);
  const shape = (n: Node): unknown =>
    n.children.length === 0 ? `${n.kind}: ${textOf(NESTED, n)}` : { [n.kind]: n.children.map(shape) };
  assert.deepEqual(tree.children.map(shape), [
    { blockquote: [
      { paragraph: ["sentence: First quoted paragraph.", "sentence: Still first."] },
      { paragraph: ["sentence: Second quoted paragraph."] },
    ] },
    { list: [
      { item: [
        { paragraph: ["sentence: First item, first paragraph."] },
        { paragraph: ["sentence: First item, second paragraph."] },
        { list: [{ item: ["sentence: Nested one."] }, { item: ["sentence: Nested two."] }] },
        { code: ["line: echo hi"] },
      ] },
      { item: ["sentence: Second item."] },
    ] },
    { table: [
      { row: ["cell: Key", "cell: Value"] },
      { row: ["cell: a", "cell: b"] },
    ] },
  ]);
});

test("j/k skips a node's own descendants and ancestors", () => {
  const es = flatten(outline(NESTED, lex));
  const t = (c: Cursor) => textOf(NESTED, es[c.at].node);
  const findIn = (kind: Node["kind"], s: string): Cursor => ({
    at: es.findIndex((e) => e.node.kind === kind && textOf(NESTED, e.node).startsWith(s)),
    below: [],
  });
  assert.ok(t(step(es, findIn("list", "1."), 1)).startsWith("| Key"), "from the list to the table, past its paragraphs");
  assert.equal(t(step(es, findIn("paragraph", "First item, first"), 1)), "First item, second paragraph.");
  assert.equal(t(step(es, findIn("cell", "Value"), 1)), "a");
});

test("moves reports where each key would go", () => {
  const item = find("item", "- notes");
  const m = moves(entries, item);
  assert.equal(m.out && text(at(m.out)), text(root.children[1].children[2]), "out to the list");
  assert.equal(m.in && text(at(m.in)), "notes.txt: blocked.");
  assert.equal(m.next && text(at(m.next)), "- config.yaml: allowed.");
  assert.equal(m.prev, undefined, "the first item has no previous item");
});
