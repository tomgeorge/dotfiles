import assert from "node:assert/strict";
import { test } from "node:test";
import { asQuote } from "./quote.ts";

test("an empty draft gets the quote as is", () => {
  assert.equal(asQuote("One.\n\nTwo.", ""), "> One.\n>\n> Two.\n\n");
});

test("a typed message gets a newline before the quote", () => {
  assert.equal(asQuote("One.", "about this:"), "\n> One.\n\n");
});

test("a draft already on a fresh line gets no extra newline", () => {
  assert.equal(asQuote("One.", "about this:\n"), "> One.\n\n");
});
