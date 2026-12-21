import assert from "node:assert/strict";
import { test } from "node:test";
// Installs stand-ins for Pi's packages; transcript.ts imports pi-tui, so it's loaded after.
import "../test-support/fake-pi.ts";

const { markedRow } = await import("./transcript.ts");

const ON = "\x1b[7m";

test("finds the reply's marked line, not an earlier line with the same styling", () => {
  const diff = ` - const w = ${ON}displayChar\x1b[27m(ch);`;
  const reply = [" Intro.", ` ${ON}The selected sentence.\x1b[27m More.`];
  const transcript = ["header", diff, "", "user asks", ...reply, "footer"];
  assert.equal(markedRow(transcript, reply, ON), 5);
});

test("finds the line when a parent pads it", () => {
  const reply = [`${ON}Selected\x1b[27m`];
  assert.equal(markedRow(["a", `\x1b[48m ${reply[0]} \x1b[49m`], reply, ON), 1);
});

test("finds nothing without a marked reply line", () => {
  assert.equal(markedRow([`${ON}x`], ["plain"], ON), undefined);
});
