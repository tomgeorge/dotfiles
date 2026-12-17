import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { commitSubject, isConventional, writesCommitMessage, writesGitHub, writesLinear } from "./command.ts";

const CLEAR = "writing-clearly-and-concisely";
const GOOGLE = "google-style";

const BOTH = [GOOGLE, CLEAR] as const;

// A tool call reduced to what the rules look at: a shell command, or a file write or edit.
type Call = { kind: "shell"; command: string } | { kind: "file"; path: string };

// Prose formats, and README with no extension; code like readme.ts isn't held.
const isDoc = (path: string) => /\.(?:md|markdown|mdx|rst|adoc|org)$/i.test(path) || /(?:^|\/)readme(?:\.txt)?$/i.test(path);

// Which calls write prose for others to read, and the skills that prose follows.
const RULES: readonly { what: string; matches: (call: Call) => boolean; skills: readonly string[] }[] = [
  { what: "committing", matches: (c) => c.kind === "shell" && writesCommitMessage(c.command), skills: BOTH },
  { what: "writing on GitHub", matches: (c) => c.kind === "shell" && writesGitHub(c.command), skills: BOTH },
  { what: "writing on Linear", matches: (c) => c.kind === "shell" && writesLinear(c.command), skills: BOTH },
  { what: "writing docs", matches: (c) => c.kind === "file" && isDoc(c.path), skills: BOTH },
];

// Holds those calls until their skills are in context, and commits until the subject is a
// Conventional Commit, so the writing follows both without being reminded.
export default function (pi: ExtensionAPI) {
  pi.on("tool_call", (event, ctx) => {
    const call = toCall(event.toolName, event.input);
    if (call === undefined) return;
    const rules = RULES.filter((r) => r.matches(call));
    if (rules.length === 0) return;

    const texts = ctx.sessionManager.buildContextEntries().flatMap((entry) => {
      if (entry.type !== "message") return [];
      const { message } = entry;
      if (
        message.role !== "user" &&
        !(message.role === "toolResult" && (message.toolName === "read" || message.toolName === "codemode"))
      ) {
        return [];
      }
      return [JSON.stringify(message.content)];
    });
    const missing = [...new Set(rules.flatMap((r) => r.skills))].filter((skill) => !isLoaded(skill, texts));
    if (missing.length > 0) {
      return {
        block: true,
        reason: `Before ${rules.map((r) => r.what).join(" and ")}, read the ${missing.join(" and ")} skill${missing.length > 1 ? "s" : ""} (SKILL.md paths are in <available_skills>) and write by ${missing.length > 1 ? "them" : "it"}, then retry.`,
      };
    }

    if (call.kind !== "shell" || !writesCommitMessage(call.command)) return;
    const subject = commitSubject(call.command);
    // shortcut: a message from a file or unusual quoting isn't checked; parse it if that gets used.
    if (subject !== undefined && !isConventional(subject)) {
      return {
        block: true,
        reason: `Commit subject "${subject}" isn't a Conventional Commit. Use "type(scope)?: description" with type one of feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert (add ! for breaking changes), then retry.`,
      };
    }
  });
}

function toCall(toolName: string, input: Record<string, unknown>): Call | undefined {
  const { command, path } = input;
  // shell_job runs commands too, so a commit or PR there is held the same way.
  if ((toolName === "bash" || toolName === "shell_job") && typeof command === "string") return { kind: "shell", command };
  if ((toolName === "write" || toolName === "edit") && typeof path === "string") return { kind: "file", path };
  return undefined;
}

/**
 * Whether a skill's body is in context: its frontmatter (read tool) or Pi's expansion of
 * /skill:<name>. The name alone isn't enough, because this gate's own reason names it.
 * `texts` are JSON-encoded message contents, so markers are encoded the same way.
 */
function isLoaded(skill: string, texts: readonly string[]): boolean {
  const markers = [`name: ${skill}\n`, `<skill name="${skill}"`].map((m) => JSON.stringify(m).slice(1, -1));
  return texts.some((t) => markers.some((m) => t.includes(m)));
}
