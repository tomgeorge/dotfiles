// Pure checks over a bash command line, so the tool_call gate stays a thin shell.

// `git [global opts] commit`, stopping at command separators so `git add . && ls commit` doesn't count.
const GIT_COMMIT = /\bgit\b[^;&|\n]*?\scommit\b/;
// -m, a short-flag cluster ending in m (-am), or --message, followed by the message.
const MESSAGE_FLAG = /\s(?:-[a-zA-Z]*m|--message)(?:=|\s+)/;
const FILE_FLAG = /\s(?:-[a-zA-Z]*F|--file)(?:=|\s+)/;
const HEREDOC_LINE = /<<-?\s*['"]?\w+['"]?[^\n]*\n/;

// `gh [-R repo] pr|issue <sub>`.
const gh = (noun: string, sub: string) =>
  new RegExp(String.raw`\bgh\s+(?:(?:-R|--repo)(?:=|\s+)\S+\s+)?(?:${noun})\s+(?:${sub})\b`);
// `linear [--workspace x] <noun> <sub>`.
const linear = (noun: string, sub: string) =>
  new RegExp(String.raw`\blinear\s+(?:--workspace(?:=|\s+)\S+\s+)?(?:${noun})\s+(?:${sub})\b`);

const GITHUB_WRITE = [
  gh("pr", "create|new|edit|comment|review"),
  gh("issue", "create|new|edit|comment"),
  linear("issue|i", "pull-request|pr"),
  // REST writes that carry text: review replies, reviews, PR body patches.
  /\bgh\s+api\b[^;&|\n]*?(?:\s-[fF]\s*|\s--(?:raw-)?field[=\s])['"]?(?:body|title)=/,
  /\bgh\s+api\b[^;&|\n]*?\b(?:pulls|issues)\b[^;&|\n]*?\s--input\b/,
  /\bgh\s+api\s+graphql\b[\s\S]*?\bmutation\b[\s\S]*?\bbody\b/,
];
const LINEAR_WRITE = [
  linear("issue|i", String.raw`create|update|comment\s+(?:add|update)`),
  linear("document|docs|doc", "create|update"),
  linear("project-update|pu|initiative-update|iu", "create"),
  /\blinear\s+api\b[\s\S]*?\bmutation\b[\s\S]*?\b(?:issue|comment|document|projectUpdate|initiativeUpdate)(?:Create|Update)\b/,
];

const CONVENTIONAL = /^(?:feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(?:\([^()\s][^()]*\))?!?: \S/;

/** The part of the command from `git ... commit` on, or undefined when it doesn't commit. */
function commitPart(command: string): string | undefined {
  const match = GIT_COMMIT.exec(command);
  return match === null ? undefined : command.slice(match.index);
}

/** Whether the command commits with a message it supplies (-m, -F), rather than reusing one (--no-edit, -C). */
export function writesCommitMessage(command: string): boolean {
  const part = commitPart(command);
  return part !== undefined && (MESSAGE_FLAG.test(part) || FILE_FLAG.test(part));
}

/**
 * The subject line of the message the command supplies, or undefined when it can't be read from
 * the command line alone (a message file, or a quoting style this doesn't parse).
 */
export function commitSubject(command: string): string | undefined {
  const part = commitPart(command);
  if (part === undefined) return undefined;

  const flag = MESSAGE_FLAG.exec(part);
  if (flag === null) {
    // -F - with a heredoc: the subject is the heredoc's first line.
    return FILE_FLAG.test(part) ? heredocFirstLine(part) : undefined;
  }
  const value = part.slice(flag.index + flag[0].length);
  if (/^"?\$\(cat\s+<</.test(value)) return heredocFirstLine(value);
  const quote = value[0];
  if (quote !== '"' && quote !== "'") return undefined;
  const end = value.slice(1).search(new RegExp(`[${quote}\\n]`));
  return end === -1 ? undefined : value.slice(1, end + 1).trim();
}

function heredocFirstLine(text: string): string | undefined {
  const start = HEREDOC_LINE.exec(text);
  if (start === null) return undefined;
  const body = text.slice(start.index + start[0].length);
  return body.split("\n").map((l) => l.trim()).find((l) => l !== "");
}

/** Whether the command writes text on GitHub: a PR or issue, its body, a comment, or a review. */
export function writesGitHub(command: string): boolean {
  return GITHUB_WRITE.some((re) => re.test(command));
}

/** Whether the command writes text on Linear: an issue, comment, document, or status update. */
export function writesLinear(command: string): boolean {
  return LINEAR_WRITE.some((re) => re.test(command));
}

/** Whether a subject follows Conventional Commits: `type(scope)!: description`. */
export function isConventional(subject: string): boolean {
  return CONVENTIONAL.test(subject);
}
