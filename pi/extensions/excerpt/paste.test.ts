import assert from "node:assert/strict";
import { test } from "node:test";
import { pasteable } from "./paste.ts";

test("an empty draft gets the quote and a closing blank line", () => {
  assert.equal(pasteable("> One.", ""), "> One.\n\n");
});

test("a typed message gets a newline before the quote", () => {
  assert.equal(pasteable("> One.", "about this:"), "\n> One.\n\n");
});

test("a draft already on a fresh line gets no extra newline", () => {
  assert.equal(pasteable("> One.", "about this:\n"), "> One.\n\n");
});
