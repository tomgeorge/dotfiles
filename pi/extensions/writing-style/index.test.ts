import assert from "node:assert/strict";
import { test } from "node:test";
import commitStyle from "./index.ts";

type Handler = (event: unknown, ctx: unknown) => unknown;

function gate(messages: unknown[]) {
  let handler: Handler | undefined;
  commitStyle({ on: (_: string, h: Handler) => { handler = h; } } as never);
  const ctx = { sessionManager: { buildContextEntries: () => messages.map((message) => ({ type: "message", message })) } };
  return (toolName: string, command: string) => {
    assert.ok(handler);
    const input = toolName === "write" || toolName === "edit" ? { path: command } : { command };
    return handler({ type: "tool_call", toolName, input }, ctx);
  };
}

const skillRead = { role: "toolResult", toolName: "read", content: [{ type: "text", text: "---\nname: writing-clearly-and-concisely\ndescription: x\n---" }] };
const skillCommand = { role: "user", content: [{ type: "text", text: '<skill name="writing-clearly-and-concisely" location="/s">\nbody\n</skill>' }] };
const googleRead = { role: "toolResult", toolName: "read", content: [{ type: "text", text: "---\nname: google-style\ndescription: x\n---" }] };
const codemodeRead = {
  role: "toolResult",
  toolName: "codemode",
  content: [{ type: "text", text: "---\nname: google-style\ndescription: x\n---\n\n---\nname: writing-clearly-and-concisely\ndescription: x\n---" }],
};

test("other tools and non-committing git pass", () => {
  const call = gate([]);
  assert.equal(call("read", `git commit -m "x"`), undefined);
  assert.equal(call("bash", "git status"), undefined);
  assert.equal(call("bash", "git commit --amend --no-edit"), undefined);
});

test("blocks a commit until the skill is in context; the gate's own reason doesn't count", () => {
  const blocked = gate([]);
  const first = blocked("bash", `git commit -m "feat: x"`);
  assert.match(JSON.stringify(first), /"block":true.*writing-clearly-and-concisely/);
  const echoed = { role: "toolResult", toolName: "bash", content: [{ type: "text", text: JSON.stringify(first) }] };
  assert.deepEqual(gate([echoed])("bash", `git commit -m "feat: x"`), first);

  for (const loaded of [skillRead, skillCommand]) assert.equal(gate([loaded, googleRead])("bash", `git commit -m "feat: x"`), undefined);
  assert.equal(gate([codemodeRead])("bash", `git commit -m "feat: x"`), undefined);
});

test("blocks a non-conventional subject; lets an unreadable one through", () => {
  const call = gate([skillRead, googleRead]);
  assert.match(JSON.stringify(call("bash", `git commit -m "Add x"`)), /"block":true.*Add x.*Conventional/);
  assert.equal(call("bash", "git commit -F msg.txt"), undefined);
});

test("commits, GitHub and Linear writes, and docs need both skills, and name only the missing ones", () => {
  for (const [tool, command] of [
    ["bash", `git commit -m "feat: x"`],
    ["bash", `gh pr create --title "x" --body "y"`],
    ["bash", `linear issue create --title x`],
    ["shell_job", `gh pr create --title "x" --body "y"`],
    ["write", "/repo/README.md"],
    ["edit", "docs/guide.mdx"],
    ["edit", "docs/readme"],
  ] as const) {
    const reason = JSON.stringify(gate([skillRead])(tool, command));
    assert.match(reason, /"block":true.*read the google-style skill /, command);
    assert.doesNotMatch(reason, /writing-clearly/, command);
    assert.match(JSON.stringify(gate([])(tool, command)), /google-style and writing-clearly-and-concisely skills/, command);
    assert.equal(gate([skillRead, googleRead])(tool, command), undefined, command);
  }
  for (const path of ["src/readme.ts", "README/notes.txt", "notes.txt"]) assert.equal(gate([])("write", path), undefined, path);
});
