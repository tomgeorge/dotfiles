import assert from "node:assert/strict";
import { test } from "node:test";
import { blockquote } from "./quote.ts";

test("quotes each line, and blank lines as a bare >", () => {
  assert.equal(blockquote("One.\n\nTwo."), "> One.\n>\n> Two.");
});
