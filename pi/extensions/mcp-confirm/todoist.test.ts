import assert from "node:assert/strict";
import { test } from "node:test";
import { findTodoistNames, todoistRows } from "./todoist.ts";

const names = new Map([
  ["t1", "Buy milk"],
  ["t2", "Call dentist"],
  ["p1", "Errands"],
  ["s1", "This week"],
]);

test("findTodoistNames collects tasks by content and projects, sections, labels by name", () => {
  assert.deepEqual(
    findTodoistNames({
      tasks: [{ id: "t1", content: "Buy milk", projectId: "p1", labels: ["home"] }],
      projects: [{ id: "p1", name: "Errands" }],
      failures: [{ item: "x", error: "nope" }],
      totalCount: 1,
    }),
    [
      ["t1", "Buy milk"],
      ["p1", "Errands"],
    ],
  );
  assert.deepEqual(findTodoistNames(undefined), []);
});

test("complete and reopen name each task, falling back to its ID", () => {
  assert.deepEqual(todoistRows("mcp__todoist__complete_tasks", { ids: ["t1", "t9"] }, names), [
    ["complete", "Buy milk"],
    ["complete", "#t9 (name unknown: not in a Todoist result this session)"],
  ]);
  assert.deepEqual(todoistRows("mcp__todoist__uncomplete_tasks", { ids: ["t2"] }, names), [["reopen", "Call dentist"]]);
});

test("add shows each task's content and where it goes, with IDs resolved", () => {
  const rows = todoistRows(
    "mcp__todoist__add_tasks",
    { tasks: [{ priority: "p1", content: "Pay rent", projectId: "inbox", dueString: "tomorrow", labels: ["home", "money"] }, { content: "Plan trip", sectionId: "s1" }] },
    names,
  );
  assert.deepEqual(rows, [
    ["add", "Pay rent\nproject: Inbox\ndue: tomorrow\npriority: p1\nlabels: home, money"],
    ["add", "Plan trip\nsection: This week"],
  ]);
});

test("update and reschedule name the task, then the changes", () => {
  assert.deepEqual(todoistRows("mcp__todoist__update_tasks", { tasks: [{ id: "t1", projectId: "p1", content: "Buy oat milk" }] }, names), [
    ["update", "Buy milk\ncontent → Buy oat milk\nproject → Errands"],
  ]);
  assert.deepEqual(todoistRows("mcp__todoist__reschedule_tasks", { tasks: [{ id: "t2", date: "2026-12-01", duration: "30m" }] }, names), [
    ["reschedule", "Call dentist\ndate → 2026-12-01\nduration → 30m"],
  ]);
});

test("delete names the object", () => {
  assert.deepEqual(todoistRows("mcp__todoist__delete_object", { type: "project", id: "p1" }, names), [["delete project", "Errands"]]);
});

test("other tools and unexpected shapes fall back to the generic table", () => {
  assert.equal(todoistRows("mcp__todoist__add_comments", { comments: [] }, names), undefined);
  assert.equal(todoistRows("mcp__slack__complete_tasks", { ids: ["t1"] }, names), undefined);
  assert.equal(todoistRows("mcp__todoist__complete_tasks", { ids: "t1" }, names), undefined);
  assert.equal(todoistRows("mcp__todoist__add_tasks", { tasks: ["x"] }, names), undefined);
});

test("control characters in names and arguments are escaped", () => {
  assert.deepEqual(todoistRows("mcp__todoist__complete_tasks", { ids: ["t3"] }, new Map([["t3", "ok\u001b[2K"]])), [["complete", "ok\\u001b[2K"]]);
});
