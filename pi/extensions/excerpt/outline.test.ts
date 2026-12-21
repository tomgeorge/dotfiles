import assert from "node:assert/strict";
import { test } from "node:test";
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
const text = (n: Node) => textOf(SRC, n);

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

test("an empty list item doesn't send the outline into endless recursion", () => {
  const tree = outline("- a\n-", lex);
  assert.deepEqual(tree.children[0].children.map((n) => n.kind), ["item", "item"]);
});

test("an unclosed code fence keeps its last line", () => {
  const src = "```\na\nb";
  assert.deepEqual(outline(src, lex).children[0].children.map((n) => textOf(src, n)), ["a", "b"]);
});

test("a table row of dashes is data, not a second separator", () => {
  const src = "| a | b |\n|---|---|\n| - | - |";
  assert.deepEqual(outline(src, lex).children[0].children.map((n) => textOf(src, n)), ["| a | b |", "| - | - |"]);
});

test("a list item whose content starts on the next line keeps it", () => {
  const src = "-\n  foo";
  const [item] = outline(src, lex).children[0].children;
  assert.deepEqual(item.children.map((n) => textOf(src, n)), ["foo"]);
});
