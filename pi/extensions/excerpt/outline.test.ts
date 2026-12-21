import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { expand, first, flatten, shrink, step, type Cursor, type Entry } from "./cursor.ts";
import { outline, textOf, type Lex, type Node } from "./outline.ts";

// Pi's packages only resolve inside Pi, so load the marked that pi-tui re-exports
// from the pi on PATH, as test-support/typecheck.sh does.
async function piLexer(): Promise<Lex> {
  const bin = realpathSync(execFileSync("sh", ["-c", "command -v pi"], { encoding: "utf8" }).trim());
  const marked = join(dirname(dirname(bin)), "lib/node_modules/pi-monorepo/node_modules/marked/lib/marked.esm.js");
  const { Marked } = await import(pathToFileURL(marked).href);
  return (src) => new Marked().lexer(src);
}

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

const lex = await piLexer();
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
