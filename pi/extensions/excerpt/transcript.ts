// Pi has no API to re-render one transcript message or to scroll the
// transcript, so this walks the component tree to the reply's Markdown
// components and asks the fullscreen TUI for its ScrollView. Each lookup
// returns nothing when Pi's internals change (or in the classic, non-fullscreen
// TUI), and callers fall back to a full re-render without scrolling.

import { Markdown, type Component, type ScrollView, type TUI } from "@earendil-works/pi-tui";

// The parts of the transcript's ScrollView this uses.
export type View = Pick<ScrollView, "scrollTop" | "viewportHeight" | "isFollowingEnd" | "getContentWidth" | "scrollTo" | "scrollToEnd">;

/** The Markdown components rendering `text`, and the transcript that scrolls them. */
export interface Transcript {
  readonly replies: readonly Component[];
  readonly view: View | undefined;
}

export function findTranscript(tui: TUI, text: string): Transcript {
  const found = walk(tui);
  return {
    replies: found.filter((c) => c instanceof Markdown && Reflect.get(c, "text") === text),
    view: primaryScrollView(tui),
  };
}

/**
 * Scrolls the reply's first marked line into view, a third of the way down,
 * unless it's already visible.
 */
export function reveal(tui: TUI, transcript: Transcript, marker: string): void {
  const { view, replies } = transcript;
  const doc = view && Reflect.get(view, "child");
  if (!view || !isComponent(doc)) return;
  const lines = doc.render(view.getContentWidth(tui.terminal.columns));
  // Rendering the transcript refreshed each Markdown component's cached lines.
  const replyLines = replies.flatMap((c) => {
    const cached: unknown = Reflect.get(c, "cachedLines");
    return Array.isArray(cached) ? cached.filter((l): l is string => typeof l === "string") : [];
  });
  const row = markedRow(lines, replyLines, marker);
  const height = view.viewportHeight;
  if (row === undefined || (row >= view.scrollTop && row < view.scrollTop + height)) return;
  view.scrollTo(Math.max(0, row - Math.floor(height / 3)), { disableFollow: true });
}

/**
 * The transcript row showing the reply's first marked line. Other messages can
 * use the same styling (edit diffs mark changed words in inverse), so the row
 * is found by the reply's own line, not by the marker alone.
 */
export function markedRow(lines: readonly string[], replyLines: readonly string[], marker: string): number | undefined {
  const target = replyLines.find((line) => line.includes(marker));
  const row = target === undefined ? -1 : lines.findIndex((line) => line.includes(target));
  return row === -1 ? undefined : row;
}

// Containers keep `children`; the fullscreen layout root is separate, but the
// transcript's messages are also mounted as plain children.
function walk(root: unknown): Component[] {
  const seen = new Set<unknown>();
  const out: Component[] = [];
  const visit = (node: unknown): void => {
    if (!isComponent(node) || seen.has(node)) return;
    seen.add(node);
    out.push(node);
    const children = Reflect.get(node, "children");
    if (Array.isArray(children)) children.forEach(visit);
  };
  visit(root);
  return out;
}

// The fullscreen TUI's own lookup; the classic TUI has none.
function primaryScrollView(tui: TUI): View | undefined {
  const get = Reflect.get(tui, "getPrimaryScrollView");
  if (typeof get !== "function") return undefined;
  const view: unknown = get.call(tui);
  return isView(view) ? view : undefined;
}

// Structural, not instanceof: Pi's viewport is built from a different copy of
// pi-tui than the one extensions import, so instanceof ScrollView is false.
function isView(value: unknown): value is View {
  return (
    isObject(value) &&
    ["scrollTo", "scrollToEnd", "getContentWidth"].every((m) => typeof Reflect.get(value, m) === "function") &&
    ["scrollTop", "viewportHeight"].every((p) => typeof Reflect.get(value, p) === "number") &&
    typeof Reflect.get(value, "isFollowingEnd") === "boolean"
  );
}

function isComponent(value: unknown): value is Component {
  return isObject(value) && typeof Reflect.get(value, "render") === "function";
}

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}
