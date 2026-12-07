import assert from "node:assert/strict";
import { test } from "node:test";
import { findYnabNames, findYnabNamesInResult, findYnabNamesInText, ynabRows } from "./ynab.ts";

const names = new Map([
  ["a1", "Checking"],
  ["c1", "Groceries"],
  ["c2", "Dining Out"],
  ["t1", "2026-11-20 · Trader Joe's · -54.12 · Checking"],
  ["t2", "2026-11-21 · Shell · -40 · Checking"],
]);

test("findYnabNames collects named objects and summarizes transactions", () => {
  assert.deepEqual(
    findYnabNames({
      category_groups: [{ id: "g1", name: "Food", categories: [{ id: "c1", name: "Groceries" }] }],
      transactions: [
        { id: "t1", date: "2026-11-20", amount: -54.12, payee_name: "Trader Joe's", account_name: "Checking", category_name: "Groceries", memo: null },
        { id: "t3", date: "2026-11-22", amount: 10, payee_name: null, account_name: "Checking", category_name: null },
      ],
    }),
    [
      ["g1", "Food"],
      ["c1", "Groceries"],
      ["t1", "2026-11-20 · Trader Joe's · -54.12 · Checking · Groceries"],
      ["t3", "2026-11-22 · (no payee) · 10 · Checking"],
    ],
  );
});

test("findYnabNames reads suggest_categories rows, whose transaction sits beside transaction_id", () => {
  assert.deepEqual(
    findYnabNames({ rows: [{ transaction_id: "t4", transaction: { date: "2026-11-23", payee: "Costco", amount: -120.5, account: "Visa" } }] }),
    [["t4", "2026-11-23 · Costco · -120.5 · Visa"]],
  );
});

test("findYnabNamesInText ignores text that isn't JSON", () => {
  assert.deepEqual(findYnabNamesInText('{"accounts":[{"id":"a1","name":"Checking"}]}'), [["a1", "Checking"]]);
  assert.deepEqual(findYnabNamesInText("Error: rate limited"), []);
});

test("ID arguments show as names under readable labels", () => {
  assert.deepEqual(ynabRows("mcp__ynab__ynab_move_money", { fromCategoryId: "c2", toCategoryId: "c1", amount: 25 }, names), [
    ["from category", "Dining Out"],
    ["to category", "Groceries"],
    ["amount", "25"],
  ]);
  assert.deepEqual(ynabRows("mcp__ynab__ynab_update_transaction", { transactionId: "t1", categoryId: "c9", memo: "milk" }, names), [
    ["transaction", "2026-11-20 · Trader Joe's · -54.12 · Checking"],
    ["category", "#c9 (name unknown: not in a YNAB result this session)"],
    ["memo", "milk"],
  ]);
});

test("bulk approve gets one row per transaction", () => {
  assert.deepEqual(ynabRows("mcp__ynab__ynab_bulk_approve_transactions", { transactionIds: ["t1", "t2"] }, names), [
    ["approve", "2026-11-20 · Trader Joe's · -54.12 · Checking"],
    ["approve", "2026-11-21 · Shell · -40 · Checking"],
  ]);
  assert.deepEqual(ynabRows("mcp__ynab__ynab_bulk_approve_transactions", { transactionIds: ["t1"], approved: false }, names), [
    ["unapprove", "2026-11-20 · Trader Joe's · -54.12 · Checking"],
  ]);
});

test("category suggestions show each transaction and its new category", () => {
  const fingerprint = `sha256:${"0".repeat(64)}`;
  assert.deepEqual(
    ynabRows(
      "mcp__ynab__ynab_apply_category_suggestions",
      { dry_run: true, suggestions: [{ transaction_id: "t2", category_id: "c1", expected_content_fingerprint: fingerprint }] },
      names,
    ),
    [
      ["dry_run", "true"],
      ["categorize", "2026-11-21 · Shell · -40 · Checking\n→ Groceries"],
    ],
  );
});

test("other tools and unexpected shapes fall back to the generic table", () => {
  assert.equal(ynabRows("mcp__todoist__ynab_move_money", { fromCategoryId: "c1" }, names), undefined);
  assert.equal(ynabRows("mcp__ynab__ynab_bulk_approve_transactions", { transactionIds: "t1" }, names), undefined);
  assert.equal(ynabRows("mcp__ynab__ynab_apply_category_suggestions", { suggestions: [{ transaction_id: "t1" }] }, names), undefined);
});

test("control characters in names are escaped", () => {
  assert.deepEqual(ynabRows("mcp__ynab__ynab_delete_transaction", { transactionId: "t5" }, new Map([["t5", "ok\u001b[2K"]])), [
    ["transaction", "ok\\u001b[2K"],
  ]);
});

test("findYnabNamesInResult reads the text blocks of the full CallToolResult", () => {
  const text = JSON.stringify({ accounts: [{ id: "a1", name: "Checking" }] });
  assert.deepEqual(findYnabNamesInResult({ content: [{ type: "text", text }, { type: "image", data: "" }] }), [["a1", "Checking"]]);
  assert.deepEqual(findYnabNamesInResult(undefined), []);
  assert.deepEqual(findYnabNamesInResult({ content: "nope" }), []);
});
