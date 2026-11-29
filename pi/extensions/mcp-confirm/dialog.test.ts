import assert from "node:assert/strict";
import { test } from "node:test";
// Installs stand-ins for Pi's packages; dialog.ts imports pi-tui, so it's loaded after.
import "../test-support/fake-pi.ts";

const { askToAllow, confirmComponent } = await import("./dialog.ts");

const paint = { accent: (s: string) => s, dim: (s: string) => s };
const bound: Record<string, string> = { "tui.select.up": "\x1b[A", "tui.select.down": "\x1b[B", "tui.select.confirm": "\r", "tui.select.cancel": "\x1b" };
const keys = { matches: (data: string, id: string) => bound[id] === data };

function open() {
  const answers: boolean[] = [];
  const c = confirmComponent({ title: "Allow slack › send?", summary: "Send a message.", rows: [["channel", "C1"]] }, paint, keys, (ok) => answers.push(ok));
  return { c, answers };
}

test("renders the heading, the table, and the key hint within the width", () => {
  const lines = open().c.render(30);
  assert.deepEqual(lines, [
    "─".repeat(30),
    " Allow slack › send?",
    " Send a message.",
    "",
    " ┌─────────┬────┐",
    " │ channel │ C1 │",
    " └─────────┴────┘",
    "",
    "❯ 1. Allow",
    "  2. Deny",
    "",
    " ↑↓ select · enter confirm · esc deny",
    "─".repeat(30),
  ]);
});

test("Allow starts focused; arrows move the focus and Enter picks it; digits pick directly; Esc denies", () => {
  const cases: [string[], boolean][] = [
    [["\r"], true],
    [["\x1b[B", "\r"], false],
    [["\x1b[B", "\x1b[B", "\x1b[A", "\r"], true],
    [["\x1b[A", "\r"], true],
    [["1"], true],
    [["2"], false],
    [["\x1b"], false],
    [["y", "n", "x", "\r"], true],
  ];
  for (const [input, want] of cases) {
    const { c, answers } = open();
    for (const key of input) c.handleInput(key);
    assert.deepEqual(answers, [want], JSON.stringify(input));
  }
});

test("moving the focus redraws the arrow", () => {
  let renders = 0;
  const c = confirmComponent({ title: "t", rows: [] }, paint, keys, () => {}, () => renders++);
  c.handleInput("\x1b[B");
  assert.equal(renders, 1);
  assert.deepEqual(c.render(20).filter((l) => /\d\./.test(l)), ["  1. Allow", "❯ 2. Deny"]);
});

test("the TUI dialog reports pi as blocked on permission, so Rex shows it waiting", async () => {
  let opts: unknown;
  const ctx = { mode: "tui", ui: { custom: async (_f: unknown, o: unknown) => ((opts = o), true) } };
  assert.equal(await askToAllow(ctx as never, { title: "Allow slack › send?", rows: [] }), true);
  assert.deepEqual(opts, { blocked: { kind: "permission", message: "Allow slack › send?" } });
});
