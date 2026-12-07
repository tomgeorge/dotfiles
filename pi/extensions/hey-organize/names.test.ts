import assert from "node:assert/strict";
import { test } from "node:test";
import { findNames, findNamesInResult, findNamesInText, NO_NAMES, withNames } from "./names.ts";

// Trimmed from real `hey_boxes get_imbox` and `hey label list` output.
const imbox = {
  next_page: "x",
  results: {
    id: 4582022,
    kind: "imbox",
    name: "Imbox",
    app_url: "https://app.hey.com/imbox",
    postings: [
      {
        id: 1290863497,
        kind: "topic",
        name: "Black Friday Weekend!",
        alternative_sender_name: "Micro Center",
        creator: { id: 5, name: "Micro Center Deals" },
        app_url: "https://app.hey.com/topics/2202959420",
        folders: [{ id: 393667, name: "Shopping", app_url: "https://app.hey.com/folders/393667" }],
        contacts: [{ id: 180147537, name: "Thomas George" }],
      },
      { id: 7, kind: "topic", name: "Lunch?", creator: { name: "Dan" }, app_url: "https://app.hey.com/topics/70" },
    ],
  },
};

test("findNames finds postings, their threads, and labels, but not boxes or contacts", () => {
  assert.deepEqual(findNames(imbox), [
    { kind: "email", postingId: 1290863497, threadId: 2202959420, email: { subject: "Black Friday Weekend!", sender: "Micro Center" } },
    { kind: "label", id: 393667, name: "Shopping" },
    { kind: "email", postingId: 7, threadId: 70, email: { subject: "Lunch?", sender: "Dan" } },
  ]);
});

test("a thread links to itself, so its ID names the thread but no posting", () => {
  assert.deepEqual(findNames({ id: 70, name: "Lunch?", app_url: "https://app.hey.com/topics/70" }), [
    { kind: "email", postingId: undefined, threadId: 70, email: { subject: "Lunch?", sender: undefined } },
  ]);
});

test("findNames reads collections and strips control characters from sender-controlled text", () => {
  assert.deepEqual(findNames([{ id: 8, name: "Trips", app_url: "https://app.hey.com/collections/8" }]), [
    { kind: "collection", id: 8, name: "Trips" },
  ]);
  const [found] = findNames({ id: 1, name: "Hi\u001b[2K\rApproved", alternative_sender_name: "x\u0007", app_url: "https://app.hey.com/topics/2" });
  assert.deepEqual(found, { kind: "email", postingId: 1, threadId: 2, email: { subject: "Hi [2K Approved", sender: "x" } });
});

test("findNamesInText ignores text that isn't JSON", () => {
  assert.deepEqual(findNamesInText("hey failed"), []);
  assert.equal(findNamesInText(JSON.stringify(imbox)).length, 3);
});

test("withNames indexes postings and threads, and later finds win", () => {
  const names = withNames(withNames(NO_NAMES, findNames(imbox)), [
    { kind: "email", postingId: 7, threadId: 70, email: { subject: "Lunch moved" } },
  ]);
  assert.equal(names.postings.get(1290863497)?.subject, "Black Friday Weekend!");
  assert.equal(names.threads.get(2202959420)?.sender, "Micro Center");
  assert.equal(names.postings.get(7)?.subject, "Lunch moved");
  assert.equal(names.labels.get(393667), "Shopping");
  assert.equal(NO_NAMES.postings.size, 0, "withNames doesn't mutate its input");
});

test("findNamesInResult reads the full CallToolResult when Pi has truncated the model's copy", () => {
  // A real Imbox page runs ~90KB; Pi keeps only the start and end of text over 20KB.
  const summary = "x".repeat(1000);
  const postings = Array.from({ length: 100 }, (_, i) => ({
    id: 1000 + i,
    kind: "topic",
    name: `Subject ${i}`,
    summary,
    creator: { name: `Sender ${i}`, email_address: `s${i}@example.com` },
    app_url: `https://app.hey.com/topics/${5000 + i}`,
  }));
  const text = JSON.stringify({ results: { id: 1, kind: "imbox", name: "Imbox", app_url: "https://app.hey.com/imbox", postings } });
  const truncated = `${text.slice(0, 10_000)}\n\n[... truncated ...]\n\n${text.slice(-10_000)}`;
  assert.deepEqual(findNamesInText(truncated), [], "the truncated copy isn't JSON");

  const found = findNamesInResult({ content: [{ type: "text", text }] });
  assert.equal(found.length, 100);
  assert.deepEqual(found[50], { kind: "email", postingId: 1050, threadId: 5050, email: { subject: "Subject 50", sender: "Sender 50" } });
});

test("findNamesInResult ignores results of unexpected shape", () => {
  for (const value of [undefined, null, "text", {}, { content: "x" }, { content: [null, 1, { type: "image" }] }]) {
    assert.deepEqual(findNamesInResult(value), []);
  }
});
