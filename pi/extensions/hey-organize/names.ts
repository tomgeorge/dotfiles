// Names for the IDs the hey_* tools take, learned from what HEY itself returned
// earlier in the session (box listings, label and collection lists). The model
// supplies only IDs, so the confirmation shows what HEY says those IDs are, not
// what the model claims they are.

export type Email = { subject: string; sender?: string };

export type Names = {
  readonly postings: ReadonlyMap<number, Email>;
  readonly threads: ReadonlyMap<number, Email>;
  readonly labels: ReadonlyMap<number, string>;
  readonly collections: ReadonlyMap<number, string>;
};

export type Found =
  | { kind: "email"; postingId?: number; threadId: number; email: Email }
  | { kind: "label"; id: number; name: string }
  | { kind: "collection"; id: number; name: string };

export const NO_NAMES: Names = { postings: new Map(), threads: new Map(), labels: new Map(), collections: new Map() };

// HEY's app_url says what an object is: /topics/<thread id>, /folders/<label id>, /collections/<id>.
const APP_URL = /^https:\/\/app\.hey\.com\/(topics|folders|collections)\/(\d+)$/;

/** Every email, label, and collection anywhere in a HEY JSON value. */
export function findNames(value: unknown): Found[] {
  if (Array.isArray(value)) return value.flatMap(findNames);
  if (typeof value !== "object" || value === null) return [];
  const nested = Object.values(value).flatMap(findNames);
  const self = describe(value);
  return self ? [self, ...nested] : nested;
}

/**
 * Names in a HEY MCP tool result. Pi passes MCP tools' whole CallToolResult as
 * `structuredContent`; read its text blocks, not the event's `content`, which
 * Pi cuts in the middle past 20KB, breaking the JSON of a box listing.
 */
export function findNamesInResult(structuredContent: unknown): Found[] {
  if (typeof structuredContent !== "object" || structuredContent === null) return [];
  const { content } = structuredContent as Record<string, unknown>;
  if (!Array.isArray(content)) return [];
  return content.flatMap((block) => {
    const text = typeof block === "object" && block !== null ? (block as Record<string, unknown>).text : undefined;
    return typeof text === "string" ? findNamesInText(text) : [];
  });
}

/** findNames over a tool result's text, which holds HEY's JSON when it holds anything useful. */
export function findNamesInText(text: string): Found[] {
  try {
    return findNames(JSON.parse(text));
  } catch {
    // Not JSON (an error message, say): nothing to learn from it.
    return [];
  }
}

/** A Names with `found` added; later finds win, so renamed threads show their new subject. */
export function withNames(names: Names, found: Found[]): Names {
  const postings = new Map(names.postings);
  const threads = new Map(names.threads);
  const labels = new Map(names.labels);
  const collections = new Map(names.collections);
  for (const f of found) {
    if (f.kind === "label") labels.set(f.id, f.name);
    else if (f.kind === "collection") collections.set(f.id, f.name);
    else {
      threads.set(f.threadId, f.email);
      if (f.postingId !== undefined) postings.set(f.postingId, f.email);
    }
  }
  return { postings, threads, labels, collections };
}

function describe(object: object): Found | undefined {
  const { id, name, app_url } = object as Record<string, unknown>;
  if (typeof id !== "number" || typeof name !== "string" || typeof app_url !== "string") return undefined;
  const match = APP_URL.exec(app_url);
  if (!match) return undefined;
  const urlId = Number(match[2]);
  switch (match[1]) {
    case "folders":
      return { kind: "label", id, name: printable(name) };
    case "collections":
      return { kind: "collection", id, name: printable(name) };
    default:
      // A posting links to its thread; a thread links to itself, so its id is no posting ID.
      return { kind: "email", postingId: id === urlId ? undefined : id, threadId: urlId, email: email(object, printable(name)) };
  }
}

function email(object: object, subject: string): Email {
  const { alternative_sender_name, creator } = object as Record<string, unknown>;
  const creatorName = typeof creator === "object" && creator !== null ? (creator as Record<string, unknown>).name : undefined;
  const sender = [alternative_sender_name, creatorName].find((s): s is string => typeof s === "string" && s !== "");
  return { subject, sender: sender === undefined ? undefined : printable(sender) };
}

// Subjects and sender names come from whoever sent the email. Control characters
// (ANSI escapes, carriage returns) could rewrite what the confirmation shows, so
// they become spaces.
function printable(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ").trim();
}
