import assert from "node:assert/strict";
import { test } from "node:test";
// Installs stand-ins for Pi's packages; index.ts imports pi-tui, so it's loaded after.
import "../test-support/fake-pi.ts";

const { default: mcpConfirm } = await import("./index.ts");

type Tool = { name: string; annotations?: { readOnlyHint?: unknown } };
type Handler = (event: unknown, ctx: unknown) => Promise<unknown>;

// Pins the gate end to end: which calls pass, which ask, and what they say.
type Entry = { type: string; customType?: string; data?: unknown };

// `session` stands in for the session file: appendEntry writes to it, and a
// fresh gate over the same array is a /reload.
function gate(tools: Tool[], answer = false, session: Entry[] = []) {
  const handlers = new Map<string, Handler>();
  const pi = {
    on: (event: string, h: Handler) => { handlers.set(event, h); },
    getAllTools: () => tools,
    appendEntry: (customType: string, data: unknown) => { session.push({ type: "custom", customType, data }); },
  };
  mcpConfirm(pi as never);
  handlers.get("session_start")!({ type: "session_start", reason: "reload" }, { sessionManager: { getBranch: () => session } });
  const prompts: [string, string][] = [];
  const ui = { confirm: async (title: string, body: string) => (prompts.push([title, body]), answer) };
  const call = (toolName: string, input: Record<string, unknown> = {}, hasUI = true) =>
    handlers.get("tool_call")!({ type: "tool_call", toolCallId: "c1", toolName, input }, { hasUI, ui });
  const result = (toolName: string, structuredContent: unknown, text?: string) =>
    handlers.get("tool_result")!(
      { type: "tool_result", toolName, input: {}, content: text === undefined ? [] : [{ type: "text", text }], structuredContent, isError: false },
      {},
    );
  return { call, result, prompts };
}

test("non-MCP tools and read-only MCP tools pass without asking", async () => {
  const g = gate([{ name: "mcp__slack__search", annotations: { readOnlyHint: true } }]);
  assert.equal(await g.call("bash"), undefined);
  assert.equal(await g.call("mcp__slack__search"), undefined);
  assert.equal(await g.call("mcp__fantastical__queryCalendarItems"), undefined, "allowlisted name");
  assert.equal(await g.call("mcp__fantastical__findAvailableTimes"), undefined, "allowlisted name");
  assert.deepEqual(g.prompts, []);
});

test("only readOnlyHint === true counts; missing, false, or truthy non-true hints ask", async () => {
  const g = gate([
    { name: "mcp__a__x", annotations: { readOnlyHint: false } },
    { name: "mcp__a__y", annotations: { readOnlyHint: "true" } },
    { name: "mcp__a__z", annotations: {} },
    { name: "mcp__a__w" },
  ]);
  for (const name of ["mcp__a__x", "mcp__a__y", "mcp__a__z", "mcp__a__w", "mcp__a__unknown", "mcp__fantastical__createCalendarItem"]) {
    assert.deepEqual(await g.call(name), { block: true, reason: `User declined ${name}` });
  }
  assert.equal(g.prompts.length, 6);
  assert.equal(g.prompts[0]?.[1], "(no arguments)");
});

test("the prompt shows the arguments; a yes lets the call run", async () => {
  const g = gate([], true);
  assert.equal(await g.call("mcp__slack__send", { channel: "C1", text: "hi" }), undefined);
  assert.deepEqual(g.prompts, [["Allow slack › send?", "┌─────────┬────┐\n│ channel │ C1 │\n├─────────┼────┤\n│ text    │ hi │\n└─────────┴────┘"]]);
});

test("without a UI, calls that need confirmation are blocked", async () => {
  const g = gate([], true);
  assert.deepEqual(await g.call("mcp__slack__send", {}, false), {
    block: true,
    reason: "mcp__slack__send may modify data and needs confirmation, but no UI is available",
  });
  assert.equal(await g.call("mcp__fantastical__queryCalendarItems", {}, false), undefined);
  assert.deepEqual(g.prompts, []);
});

test("Todoist prompts name tasks that an earlier Todoist result returned", async () => {
  const g = gate([]);
  await g.result("mcp__todoist__find_tasks", { tasks: [{ id: "t1", content: "Buy milk" }] });
  await g.result("mcp__slack__search", { tasks: [{ id: "t2", content: "Not from Todoist" }] });
  await g.call("mcp__todoist__complete_tasks", { ids: ["t1", "t2"] });
  assert.match(g.prompts[0]?.[1] ?? "", /│ complete │ Buy milk +│/);
  assert.match(g.prompts[0]?.[1] ?? "", /│ complete │ #t2 \(name unknown/);
});

test("YNAB prompts name categories from an earlier YNAB result, even one too big for the model's copy", async () => {
  const g = gate([]);
  const categories = JSON.stringify({ category_groups: [{ id: "g1", name: "Food", categories: [{ id: "c1", name: "Groceries" }] }] });
  // Pi cuts the middle out of long MCP text in `content`; `structuredContent` keeps the whole CallToolResult.
  await g.result("mcp__ynab__ynab_list_categories", { content: [{ type: "text", text: categories }] }, `${categories.slice(0, 20)}…[truncated]`);
  await g.call("mcp__ynab__ynab_update_category_budget", { month: "2026-11-01", categoryId: "c1", budgeted: 500 });
  assert.match(g.prompts[0]?.[1] ?? "", /│ category +│ Groceries +│/);
});

test("names survive a reload, saved once each, and malformed saved entries are ignored", async () => {
  const session: Entry[] = [{ type: "custom", customType: "mcp-confirm-names", data: { service: "ynab", pairs: [["x", 1], "junk"] } }];
  const before = gate([], false, session);
  const plans = { content: [{ type: "text", text: JSON.stringify([{ id: "p1", name: "2026" }]) }] };
  await before.result("mcp__ynab__ynab_list_plans", plans);
  await before.result("mcp__ynab__ynab_list_plans", plans);
  await before.result("mcp__todoist__find_tasks", { tasks: [{ id: "t1", content: "Buy milk" }] });
  assert.equal(session.length, 3, "a repeat result saves nothing new");

  const after = gate([], false, session);
  await after.call("mcp__ynab__ynab_update_transaction", { planId: "p1", transactionId: "x" });
  await after.call("mcp__todoist__complete_tasks", { ids: ["t1"] });
  assert.match(after.prompts[0]?.[1] ?? "", /│ plan +│ 2026 +│/);
  assert.match(after.prompts[0]?.[1] ?? "", /│ transaction │ #x \(name unknown/);
  assert.match(after.prompts[1]?.[1] ?? "", /│ complete │ Buy milk +│/);
});
