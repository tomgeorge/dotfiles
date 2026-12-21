import assert from "node:assert/strict";
import { test } from "node:test";
import { highlight } from "./highlight.ts";

const MARK = { on: "[", off: "]" };
const mark = (src: string, part: string) => {
  const start = src.indexOf(part);
  return highlight(src, { start, end: start + part.length }, MARK);
};

test("wraps a sentence inside a line", () => {
  assert.equal(mark("One. Two. Three.", "Two."), "One. [Two.] Three.");
});

test("wraps each line of a multi-line span on its own", () => {
  assert.equal(mark("a b\nc d\ne f", "b\nc d\ne"), "a [b]\n[c d]\n[e] f");
});

test("keeps list markers, headings, quotes, and table pipes outside the mark", () => {
  assert.equal(mark("- item one\n- item two", "- item two"), "- item one\n- [item two]");
  assert.equal(mark("1. first", "1. first"), "1. [first]");
  assert.equal(mark("## Title", "## Title"), "## [Title]");
  assert.equal(mark("> quoted", "> quoted"), "> [quoted]");
  assert.equal(mark("| a | b |", "| a | b |"), "| [a | b |]");
});

test("leaves fences and table separators untouched", () => {
  const code = "```bash\nx=1\n```";
  assert.equal(mark(code, code), "```bash\n[x=1]\n```");
  const table = "| a |\n|---|\n| b |";
  assert.equal(mark(table, table), "| [a |]\n|---|\n| [b |]");
});
