import assert from "node:assert/strict";
import { test } from "node:test";
import { pasteable } from "./paste.ts";

test("quotes each line, blank lines as a bare >, and closes with a blank line", () => {
  assert.equal(pasteable("One.\n\nTwo.", ""), "> One.\n>\n> Two.\n\n");
});

test("a typed message gets a newline before the quote", () => {
  assert.equal(pasteable("One.", "about this:"), "\n> One.\n\n");
});

test("a draft already on a fresh line gets no extra newline", () => {
  assert.equal(pasteable("One.", "about this:\n"), "> One.\n\n");
});
