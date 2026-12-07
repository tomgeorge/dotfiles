import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { allowed, loadAllowlist } from "./allow.ts";
import { askToAllow } from "./dialog.ts";
import { argRows, describeTool } from "./format.ts";
import { findTodoistNames, todoistRows, type TodoistNames } from "./todoist.ts";
import { findYnabNamesInResult, ynabRows, type YnabNames } from "./ynab.ts";

const ALLOWLIST = fileURLToPath(new URL("./readonly.json", import.meta.url));

// Asks before any MCP tool call that its server doesn't mark read-only, so the
// model can't post to Slack (or write elsewhere) without a human yes. Codemode
// script calls pass through tool_call too, so they are gated the same way.
// Hints are the server's claim, not verified; a missing hint means "may write".
export default function (pi: ExtensionAPI) {
  // Fail closed: an unreadable allowlist means nothing extra is allowed.
  let extraReadOnly: string[] = [];
  try {
    extraReadOnly = loadAllowlist(ALLOWLIST);
  } catch (error) {
    console.error(`mcp-confirm: ignoring allowlist: ${error instanceof Error ? error.message : String(error)}`);
  }

  // Names Todoist and YNAB have returned this session, so prompts can show them instead of IDs:
  // Todoist tasks, projects, and sections; YNAB plans, accounts, categories, payees, and transactions.
  let todoistNames: TodoistNames = new Map();
  let ynabNames: YnabNames = new Map();
  pi.on("tool_result", (event) => {
    if (event.isError) return;
    if (event.toolName.startsWith("mcp__todoist__")) {
      const found = findTodoistNames(event.structuredContent);
      if (found.length > 0) todoistNames = new Map([...todoistNames, ...found]);
    } else if (event.toolName.startsWith("mcp__ynab__")) {
      const found = findYnabNamesInResult(event.structuredContent);
      if (found.length > 0) ynabNames = new Map([...ynabNames, ...found]);
    }
  });

  pi.on("tool_call", async (event, ctx) => {
    if (!event.toolName.startsWith("mcp__")) return;
    const tool = pi.getAllTools().find((t) => t.name === event.toolName);
    if (tool?.annotations?.readOnlyHint === true) return;
    if (allowed(extraReadOnly, event.toolName)) return;

    if (!ctx.hasUI) {
      return { block: true, reason: `${event.toolName} may modify data and needs confirmation, but no UI is available` };
    }
    const rows =
      todoistRows(event.toolName, event.input, todoistNames) ??
      ynabRows(event.toolName, event.input, ynabNames) ??
      argRows(event.input);
    const ok = await askToAllow(ctx, { ...describeTool(event.toolName, tool?.description), rows });
    if (!ok) return { block: true, reason: `User declined ${event.toolName}` };
  });
}
