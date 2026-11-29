import { execFile } from "node:child_process";
import { userInfo } from "node:os";
import { type Email, type Names, NO_NAMES } from "./names.ts";

// Same binary the hey MCP servers in nix/modules/features/pi.nix run, so the tools and the MCP servers share one login.
// The username differs per machine (tgeorge personal, tom.george work), so derive it.
export const HEY_BIN = `/etc/profiles/per-user/${userInfo().username}/bin/hey`;
export const MAX_IDS = 100;

// Box kinds, not names: kinds are stable and `hey move --to` accepts them.
// Imbox is allowed so a wrong move can be undone.
export const BOXES = { feed: "feedbox", trail: "trailbox", aside: "asidebox", imbox: "imbox" } as const;
export type Box = keyof typeof BOXES;

// `hey bubble up` takes exactly one of these; "on" also needs a date.
export const BUBBLE_WHEN = ["now", "tomorrow", "weekend", "next-week", "on"] as const;
export type BubbleWhen = (typeof BUBBLE_WHEN)[number];

export type Op =
  | { kind: "move"; postingIds: number[]; to: Box }
  | { kind: "label"; postingIds: number[]; labelId: number }
  | { kind: "collection"; threadIds: number[]; collectionId: number }
  | { kind: "seen"; postingIds: number[] }
  | { kind: "bubble"; postingIds: number[]; when: BubbleWhen; on?: string }
  | { kind: "bubble-pop"; postingIds: number[] }
  | { kind: "list-labels" }
  | { kind: "list-collections" };

function checkId(id: number, what: string): string {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error(`${what} must be a positive integer, got ${id}`);
  return String(id);
}

function checkDate(date: string | undefined): string {
  const match = date?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const parsed = match ? new Date(Date.UTC(+match[1], +match[2] - 1, +match[3])) : undefined;
  // Round-tripping rejects dates like 2026-02-30 that Date would roll over.
  if (!parsed || parsed.toISOString().slice(0, 10) !== date) throw new Error(`on must be a YYYY-MM-DD date, got ${date}`);
  return date;
}

function checkIds(ids: number[], what: string): string[] {
  if (ids.length === 0) throw new Error(`Give at least one ${what}`);
  if (ids.length > MAX_IDS) throw new Error(`At most ${MAX_IDS} ${what}s per call, got ${ids.length}`);
  return [...new Set(ids)].map((id) => checkId(id, what));
}

/** The hey argv for an op. Every op maps to one fixed subcommand; nothing else is reachable. */
export function buildArgs(op: Op): string[] {
  switch (op.kind) {
    case "move":
      if (!(op.to in BOXES)) throw new Error(`Unknown box ${op.to}`);
      return ["move", ...checkIds(op.postingIds, "posting ID"), "--to", BOXES[op.to], "--json"];
    case "label":
      return ["label", "add", ...checkIds(op.postingIds, "posting ID"), "--to", checkId(op.labelId, "labelId"), "--json"];
    case "collection":
      return ["collection", "add", ...checkIds(op.threadIds, "thread ID"), "--to", checkId(op.collectionId, "collectionId"), "--json"];
    case "seen":
      return ["seen", ...checkIds(op.postingIds, "posting ID"), "--json"];
    case "bubble": {
      const ids = checkIds(op.postingIds, "posting ID");
      if (!BUBBLE_WHEN.includes(op.when)) throw new Error(`Unknown bubble time ${op.when}`);
      if (op.when !== "on" && op.on !== undefined) throw new Error(`on is only allowed with when=on`);
      const when = op.when === "on" ? ["--on", checkDate(op.on)] : [`--${op.when}`];
      return ["bubble", "up", ...ids, ...when, "--json"];
    }
    case "bubble-pop":
      return ["bubble", "pop", ...checkIds(op.postingIds, "posting ID"), "--json"];
    case "list-labels":
      return ["label", "list", "--all", "--json"];
    case "list-collections":
      return ["collection", "list", "--all", "--json"];
  }
}

// Fields stay unknown: they come straight from hey's output and are only compared or interpolated.
type Envelope = { ok?: unknown; data?: unknown; error?: unknown; hint?: unknown };

function envelope(text: string): Envelope | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Not JSON: the caller falls back to the other stream, then to the raw text.
    return undefined;
  }
  if (parsed === null) return undefined;
  // Any other JSON value still counts as stdout's answer, with no envelope fields.
  return typeof parsed === "object" ? (parsed as Envelope) : {};
}

/** Parse hey's `--json` envelope; throw with hey's error and hint when it reports failure. */
export function parseResult(stdout: string, stderr: string, exitCode: number): unknown {
  // hey prints success to stdout and its error envelope to stderr.
  const body = envelope(stdout) ?? envelope(stderr);
  if (body?.ok === true && exitCode === 0) return body.data ?? null;
  const reason = body?.error ?? (stderr.trim() || stdout.trim() || "no output");
  throw new Error(`hey failed (exit code ${exitCode}): ${reason}${body?.hint ? ` (${body.hint})` : ""}`);
}

export function runHey(args: string[], signal?: AbortSignal, bin = HEY_BIN): Promise<unknown> {
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      args,
      { signal, timeout: 60_000, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, HEY_NONINTERACTIVE: "1" } },
      (error, stdout, stderr) => {
        const exitCode = error ? error.code : 0;
        // A non-numeric code means hey never ran (ENOENT, abort, timeout), so there is no envelope to parse.
        if (typeof exitCode !== "number") return reject(error);
        try {
          resolve(parseResult(stdout, stderr, exitCode));
        } catch (e) {
          reject(e);
        }
      },
    );
  });
}

const BOX_NAMES: Record<Box, string> = { feed: "the Feed", trail: "the Paper Trail", aside: "Set Aside", imbox: "the Imbox" };
const BUBBLE_NAMES: Record<Exclude<BubbleWhen, "on">, string> = {
  now: "now",
  tomorrow: "tomorrow morning",
  weekend: "Saturday morning",
  "next-week": "Monday morning",
};

/** What an op will do, for the confirmation prompt: a heading, then one line per email by subject. */
export function summarize(op: Op, names: Names = NO_NAMES): string {
  switch (op.kind) {
    case "move":
      return describe(`Move ${count(op.postingIds, "email")} to ${BOX_NAMES[op.to]}`, op.postingIds, names.postings);
    case "label":
      return describe(`Add label ${named(names.labels, op.labelId)} to ${count(op.postingIds, "email")}`, op.postingIds, names.postings);
    case "collection":
      return describe(
        `Add ${count(op.threadIds, "thread")} to collection ${named(names.collections, op.collectionId)}`,
        op.threadIds,
        names.threads,
      );
    case "seen":
      return describe(`Mark ${count(op.postingIds, "email")} seen`, op.postingIds, names.postings);
    case "bubble":
      return describe(
        `Bubble up ${count(op.postingIds, "email")} ${op.when === "on" ? `on ${op.on}` : BUBBLE_NAMES[op.when]}`,
        op.postingIds,
        names.postings,
      );
    case "bubble-pop":
      return describe(`Cancel bubble-up on ${count(op.postingIds, "email")}`, op.postingIds, names.postings);
    case "list-labels":
    case "list-collections":
      return op.kind;
  }
}

function describe(heading: string, ids: number[], emails: ReadonlyMap<number, Email>): string {
  return [`${heading}:`, ...[...new Set(ids)].map((id) => `• ${emailLine(id, emails.get(id))}`)].join("\n");
}

// IDs show only when the subject is unknown: they're what the user can't read.
function emailLine(id: number, email: Email | undefined): string {
  if (!email) return `#${id} (subject unknown: not in a HEY listing this session)`;
  return email.sender ? `${email.subject} — ${email.sender}` : email.subject;
}

function named(names: ReadonlyMap<number, string>, id: number): string {
  const name = names.get(id);
  return name === undefined ? `#${id}` : `"${name}" (#${id})`;
}

function count(ids: number[], noun: string): string {
  const n = new Set(ids).size;
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}
