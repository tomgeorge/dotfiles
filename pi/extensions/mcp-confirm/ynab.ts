import { argRows, clean, type Row } from "./format.ts";

// YNAB's write tools take UUIDs for accounts, categories, payees, and
// transactions, which say nothing in a prompt. These rows name them by what
// YNAB returned earlier in the session, not by anything the model says.

/** YNAB object IDs to a plan, account, category, or payee name, or a transaction's summary. */
export type YnabNames = ReadonlyMap<string, string>;

const TOOL_PREFIX = "mcp__ynab__";

// Arguments whose value is a YNAB ID, and the label they show under.
const ID_FIELDS: ReadonlyMap<string, string> = new Map([
  ["planId", "plan"],
  ["budgetId", "plan"],
  ["transactionId", "transaction"],
  ["accountId", "account"],
  ["payeeId", "payee"],
  ["categoryId", "category"],
  ["fromCategoryId", "from category"],
  ["toCategoryId", "to category"],
]);

/** Every [id, name] pair in a YNAB tool's JSON result. */
export function findYnabNames(value: unknown): [string, string][] {
  if (Array.isArray(value)) return value.flatMap(findYnabNames);
  if (typeof value !== "object" || value === null) return [];
  const nested = Object.values(value).flatMap(findYnabNames);
  const self = describe(value as Record<string, unknown>);
  return self ? [self, ...nested] : nested;
}

/**
 * Names in a YNAB tool result. Pi passes MCP tools' whole CallToolResult as
 * `structuredContent`; read its text blocks, not the event's `content`, which
 * Pi cuts in the middle past 20KB, breaking the JSON of big transaction lists.
 */
export function findYnabNamesInResult(structuredContent: unknown): [string, string][] {
  if (typeof structuredContent !== "object" || structuredContent === null) return [];
  const { content } = structuredContent as Record<string, unknown>;
  if (!Array.isArray(content)) return [];
  return content.flatMap((block) => {
    const text = typeof block === "object" && block !== null ? (block as Record<string, unknown>).text : undefined;
    return typeof text === "string" ? findYnabNamesInText(text) : [];
  });
}

/** findYnabNames over a tool result's text, which holds YNAB's JSON when it holds anything useful. */
export function findYnabNamesInText(text: string): [string, string][] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Not JSON (an error message, say): nothing to learn from it.
    return [];
  }
  return findYnabNames(parsed);
}

// Named objects (plans, accounts, categories, payees) carry id and name.
// Transactions carry id, date, and amount; ynab_suggest_categories nests them
// under `transaction` beside a `transaction_id`.
function describe(obj: Record<string, unknown>): [string, string] | undefined {
  const { id, name, transaction_id, transaction } = obj;
  if (typeof id === "string" && typeof name === "string") return [id, name];
  if (typeof id === "string" && isTransaction(obj)) return [id, transactionSummary(obj)];
  if (typeof transaction_id === "string" && typeof transaction === "object" && transaction !== null) {
    const t = transaction as Record<string, unknown>;
    if (isTransaction(t)) return [transaction_id, transactionSummary(t)];
  }
  return undefined;
}

function isTransaction(obj: Record<string, unknown>): boolean {
  return typeof obj.date === "string" && typeof obj.amount === "number";
}

/** "2026-11-20 · Trader Joe's · -54.12 · Checking · Groceries", skipping parts YNAB left out. */
function transactionSummary(t: Record<string, unknown>): string {
  const payee = t.payee_name ?? t.payee;
  const parts = [t.date, typeof payee === "string" ? payee : "(no payee)", String(t.amount), t.account_name ?? t.account, t.category_name];
  return parts.filter((p): p is string => typeof p === "string" && p !== "").join(" · ");
}

/**
 * Rows for a YNAB write with every known ID shown as its name, or undefined for
 * any other tool or an input of unexpected shape, which then gets the generic table.
 */
export function ynabRows(toolName: string, input: unknown, names: YnabNames): Row[] | undefined {
  if (!toolName.startsWith(TOOL_PREFIX) || typeof input !== "object" || input === null) return undefined;
  const { transactionIds, approved, suggestions, ...rest } = input as Record<string, unknown>;
  const lookup = (id: string) => nameOf(id, names);
  switch (toolName.slice(TOOL_PREFIX.length)) {
    case "ynab_bulk_approve_transactions": {
      if (!isStringArray(transactionIds)) return undefined;
      const verb = approved === false ? "unapprove" : "approve";
      return [...fieldRows(rest, lookup), ...transactionIds.map((id): Row => [verb, lookup(id)])];
    }
    case "ynab_apply_category_suggestions": {
      if (!Array.isArray(suggestions) || !suggestions.every(isSuggestion)) return undefined;
      // The fingerprint only guards against the transaction changing underneath; it isn't written.
      return [
        ...fieldRows(rest, lookup),
        ...suggestions.map((s): Row => ["categorize", `${lookup(s.transaction_id)}\n→ ${lookup(s.category_id)}`]),
      ];
    }
    default:
      return fieldRows(input as Record<string, unknown>, lookup);
  }
}

type Suggestion = { transaction_id: string; category_id: string };

function isSuggestion(value: unknown): value is Suggestion {
  if (typeof value !== "object" || value === null) return false;
  const { transaction_id, category_id } = value as Record<string, unknown>;
  return typeof transaction_id === "string" && typeof category_id === "string";
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

/** The generic table, with ID arguments relabeled and shown as names. */
function fieldRows(args: Record<string, unknown>, lookup: (id: string) => string): Row[] {
  const resolved = Object.entries(args).map(([key, value]) => {
    const label = ID_FIELDS.get(key);
    return label !== undefined && typeof value === "string" ? [label, lookup(value)] : [key, value];
  });
  return argRows(Object.fromEntries(resolved));
}

// The ID shows only when the name is unknown: it's what the user can't read.
function nameOf(id: string, names: YnabNames): string {
  const name = names.get(id);
  return name === undefined ? `#${clean(id)} (name unknown: not in a YNAB result this session)` : clean(name);
}
