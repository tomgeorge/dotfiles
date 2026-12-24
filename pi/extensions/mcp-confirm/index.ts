import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { allowed, loadAllowlist } from "./allow.ts";
import { askToAllow } from "./dialog.ts";
import { argRows, describeTool } from "./format.ts";
import { findTodoistNames, todoistRows, type TodoistNames } from "./todoist.ts";
import { findYnabNamesInResult, ynabRows, type YnabNames } from "./ynab.ts";

const ALLOWLIST = fileURLToPath(new URL("./readonly.json", import.meta.url));

// Session entry holding names learned from one tool result, so /reload and
// resume don't forget them. Not part of the model's context.
const NAMES_ENTRY = "mcp-confirm-names";
type Service = "todoist" | "ynab";

/** The [id, name] pairs in a saved entry's data, dropping anything malformed. */
function savedNames(data: unknown): { service: Service; pairs: [string, string][] } | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const { service, pairs } = data as Record<string, unknown>;
  if ((service !== "todoist" && service !== "ynab") || !Array.isArray(pairs)) return undefined;
  const valid = pairs.filter(
    (p): p is [string, string] => Array.isArray(p) && p.length === 2 && typeof p[0] === "string" && typeof p[1] === "string",
  );
  return { service, pairs: valid };
}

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
  // Saved to the session as they're learned and rebuilt from the branch on start.
  const names: Record<Service, Map<string, string>> = { todoist: new Map(), ynab: new Map() };
  const todoistNames: TodoistNames = names.todoist;
  const ynabNames: YnabNames = names.ynab;

  pi.on("session_start", (_event, ctx) => {
    names.todoist.clear();
    names.ynab.clear();
    for (const entry of ctx.sessionManager.getBranch()) {
      if (entry.type !== "custom" || entry.customType !== NAMES_ENTRY) continue;
      const saved = savedNames(entry.data);
      if (saved) for (const [id, name] of saved.pairs) names[saved.service].set(id, name);
    }
  });

  const learn = (service: Service, found: [string, string][]) => {
    const known = names[service];
    const fresh = found.filter(([id, name]) => known.get(id) !== name);
    if (fresh.length === 0) return;
    for (const [id, name] of fresh) known.set(id, name);
    pi.appendEntry(NAMES_ENTRY, { service, pairs: fresh });
  };

  pi.on("tool_result", (event) => {
    if (event.isError) return;
    if (event.toolName.startsWith("mcp__todoist__")) learn("todoist", findTodoistNames(event.structuredContent));
    else if (event.toolName.startsWith("mcp__ynab__")) learn("ynab", findYnabNamesInResult(event.structuredContent));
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
