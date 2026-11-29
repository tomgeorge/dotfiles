import { clean, type Row } from "./format.ts";

// Todoist's write tools take bare IDs (complete_tasks is just `ids`), so the
// generic argument table can't say which tasks a call touches. These rows name
// tasks, projects, and sections by what Todoist returned earlier in the session,
// not by anything the model says about them.

/** Todoist object IDs to their task content or project, section, or label name. */
export type TodoistNames = ReadonlyMap<string, string>;

const TOOL_PREFIX = "mcp__todoist__";

// "inbox" stands in for a project ID in Todoist's tools.
const INBOX: TodoistNames = new Map([["inbox", "Inbox"]]);

// Shown in this order; fields not listed follow in input order.
const FIELD_LABELS: ReadonlyMap<string, string> = new Map([
  ["content", "content"],
  ["projectId", "project"],
  ["sectionId", "section"],
  ["parentId", "parent"],
  ["dueString", "due"],
  ["date", "date"],
  ["deadlineDate", "deadline"],
  ["duration", "duration"],
  ["priority", "priority"],
  ["labels", "labels"],
  ["responsibleUser", "assignee"],
  ["description", "description"],
]);

// Fields whose value is another Todoist object's ID.
const ID_FIELDS: ReadonlySet<string> = new Set(["projectId", "sectionId", "parentId"]);

/** Every [id, name] pair in a Todoist tool's structured result. */
export function findTodoistNames(value: unknown): [string, string][] {
  if (Array.isArray(value)) return value.flatMap(findTodoistNames);
  if (typeof value !== "object" || value === null) return [];
  const { id, content, name } = value as Record<string, unknown>;
  const label = typeof content === "string" ? content : name;
  const nested = Object.values(value).flatMap(findTodoistNames);
  return typeof id === "string" && typeof label === "string" ? [[id, label], ...nested] : nested;
}

/**
 * Rows for a Todoist task write, one per task, or undefined for any other tool
 * or an input of unexpected shape, which then gets the generic table.
 */
export function todoistRows(toolName: string, input: unknown, names: TodoistNames): Row[] | undefined {
  if (!toolName.startsWith(TOOL_PREFIX) || typeof input !== "object" || input === null) return undefined;
  const args = input as Record<string, unknown>;
  const lookup = (id: string) => names.get(id) ?? INBOX.get(id);
  switch (toolName.slice(TOOL_PREFIX.length)) {
    case "add_tasks":
      return eachTask(args.tasks, (task) => ["add", [text(task.content), ...fieldLines(task, ["content"], ":", lookup)].join("\n")]);
    case "update_tasks":
      return eachTask(args.tasks, (task) => ["update", [nameOf(task.id, lookup), ...fieldLines(task, ["id"], " →", lookup)].join("\n")]);
    case "reschedule_tasks":
      return eachTask(args.tasks, (task) => ["reschedule", [nameOf(task.id, lookup), ...fieldLines(task, ["id"], " →", lookup)].join("\n")]);
    case "complete_tasks":
      return eachId(args.ids, (id) => ["complete", nameOf(id, lookup)]);
    case "uncomplete_tasks":
      return eachId(args.ids, (id) => ["reopen", nameOf(id, lookup)]);
    case "delete_object":
      return typeof args.type === "string" && typeof args.id === "string"
        ? [[`delete ${clean(args.type)}`, nameOf(args.id, lookup)]]
        : undefined;
    default:
      return undefined;
  }
}

type Lookup = (id: string) => string | undefined;
type Task = Record<string, unknown>;

function eachTask(tasks: unknown, row: (task: Task) => Row): Row[] | undefined {
  if (!Array.isArray(tasks) || !tasks.every((t): t is Task => typeof t === "object" && t !== null)) return undefined;
  return tasks.map(row);
}

function eachId(ids: unknown, row: (id: string) => Row): Row[] | undefined {
  if (!Array.isArray(ids) || !ids.every((id): id is string => typeof id === "string")) return undefined;
  return ids.map(row);
}

// The ID shows only when the name is unknown: it's what the user can't read.
function nameOf(id: unknown, lookup: Lookup): string {
  const key = typeof id === "string" ? id : JSON.stringify(id) ?? String(id);
  const name = lookup(key);
  return name === undefined ? `#${clean(key)} (name unknown: not in a Todoist result this session)` : clean(name);
}

/** One "label: value" line per field the call sets, IDs resolved to names. */
function fieldLines(task: Task, skip: string[], separator: string, lookup: Lookup): string[] {
  const known = [...FIELD_LABELS.keys()].filter((k) => k in task);
  const rest = Object.keys(task).filter((k) => !FIELD_LABELS.has(k));
  return [...known, ...rest]
    .filter((key) => !skip.includes(key))
    .map((key) => {
      const label = FIELD_LABELS.get(key) ?? clean(key);
      const value = task[key];
      const shown = ID_FIELDS.has(key) && typeof value === "string" ? nameOf(value, lookup) : text(value);
      return `${label}${separator} ${shown}`;
    });
}

function text(value: unknown): string {
  if (typeof value === "string") return value === "" ? '""' : clean(value);
  if (Array.isArray(value) && value.every((v) => typeof v === "string")) return value.length === 0 ? "(none)" : value.map(clean).join(", ");
  return clean(JSON.stringify(value) ?? String(value));
}
