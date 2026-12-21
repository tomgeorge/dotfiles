import assert from "node:assert/strict";
import { test } from "node:test";
import { highlight } from "./highlight.ts";

const MARK = { on: "[", off: "]" };
const mark = (src: string, part: string) => {
  const start = src.indexOf(part);
  return highlight(src, { start, end: start + part.length }, MARK);
};

test("keeps emphasis delimiters outside the mark", () => {
  assert.equal(mark("x _Italic opens_ y", "_Italic opens_ y"), "x _[Italic opens_ y]");
  assert.equal(mark("**Bold**", "**Bold**"), "**[Bold]**");
});

test("wraps a sentence inside a line", () => {
  assert.equal(mark("One. Two. Three.", "Two."), "One. [Two.] Three.");
});

test("wraps each line of a multi-line span on its own", () => {
  assert.equal(mark("a b\nc d\ne f", "b\nc d\ne"), "a [b]\n[c d]\n[e] f");
});

test("keeps list markers, headings, and quote markers outside the mark", () => {
  assert.equal(mark("- item one\n- item two", "- item two"), "- item one\n- [item two]");
  assert.equal(mark("1. first", "1. first"), "1. [first]");
  assert.equal(mark("## Title", "## Title"), "## [Title]");
  assert.equal(mark("> quoted", "> quoted"), "> [quoted]");
  // Without a separator row this line is a paragraph, not a table.
  assert.equal(mark("| a | b |", "| a | b |"), "[| a | b |]");
});

test("a marked code line drops its block's language, so no highlighter splits the marks", () => {
  const code = "```go\nx := 1\n```";
  assert.equal(mark(code, "x := 1"), "```\n[x := 1]\n```");
  assert.equal(mark("> ```go\n> x := 1\n> ```", "x := 1"), "> ```\n> [x := 1]\n> ```", "inside a quote too");
  assert.equal(mark("```go\nx := 1\n```\n\nText.", "Text."), "```go\nx := 1\n```\n\n[Text.]", "unmarked blocks keep theirs");
});

test("code lines are marked as code: no list, heading, emphasis, or table syntax", () => {
  assert.equal(mark("```sh\n# a comment\n```", "# a comment"), "```\n[# a comment]\n```");
  assert.equal(mark("```\n*ptr = 1\n```", "*ptr = 1"), "```\n[*ptr = 1]\n```");
  const pipes = "```\na | b\n--|--\n```";
  assert.equal(mark(pipes, "a | b\n--|--"), "```\n[a | b]\n[--|--]\n```");
});

test("marks table cells one by one and leaves fences and separators untouched", () => {
  const code = "```bash\nx=1\n```";
  assert.equal(mark(code, code), "```\n[x=1]\n```");
  const table = "| a |\n|---|\n| b |";
  assert.equal(mark(table, table), "| [a] |\n|---|\n| [b] |");
});

// Property: highlighting any node must not change how marked reads the Markdown.
// Rendered to HTML with the mark codes removed, it matches the original.
test("highlighting any node keeps the Markdown structure", async () => {
  const { testMarked } = await import("../md-textobjects/test-marked.ts");
  const { outline } = await import("../md-textobjects/outline.ts");
  const { flatten } = await import("./cursor.ts");
  const Marked = await testMarked();
  const ANSI = { on: "\x1b[7m", off: "\x1b[27m" };
  // A code block with a marked line loses its language on purpose; see highlight.ts.
  const html = (md: string) =>
    new Marked().parse(md, { async: false }).replaceAll(ANSI.on, "").replaceAll(ANSI.off, "").replace(/ class="language-\w+"/g, "");
  const src = [
    "## Results with **bold**",
    "",
    "This has **bold text**, some _italic words_, *more italics*, and `inline code`. **Bold opens** a sentence. A snake_case_name and ~~struck~~ text end _here_.",
    "",
    "| Tool | Exit code | Meaning |",
    "|------|-----------|---------|",
    "| grep | 1 | **No** matches |",
    "| diff | 1 | Files _differ_ |",
    "",
    "> A quote with **bold** inside. _Italic opens_ the second.",
    "",
    "- An item with _italics_. And `code` here.",
    "- **Bold item**.",
    "",
    "```bash",
    "x=1 # **not bold**",
    "```",
    "",
    "> First quoted paragraph with _italics_.",
    ">",
    "> Second quoted paragraph. It has **two** sentences.",
    ">",
    "> | Key | Value |",
    "> |-----|-------|",
    "> | a | **b** |",
    "",
    "1. First item, first paragraph.",
    "",
    "   First item, second paragraph with `code`.",
    "",
    "   - Nested _one_.",
    "   - Nested **two**.",
    "",
    "   ```sh",
    "   echo hi",
    "   ```",
    "2. Second item.",
  ].join("\n");
  const expected = html(src);
  const broken = flatten(outline(src, (s) => new Marked().lexer(s)))
    .filter(({ node }) => html(highlight(src, node, ANSI)) !== expected)
    .map(({ node }) => `${node.kind}: ${src.slice(node.start, node.end).slice(0, 60)}`);
  assert.deepEqual(broken, []);
});
