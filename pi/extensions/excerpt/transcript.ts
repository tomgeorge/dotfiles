// Pi has no API to re-render one transcript message or to scroll the
// transcript, so this walks the component tree to the reply's Markdown
// components and asks the fullscreen TUI for its ScrollView. Each lookup returns nothing when
// Pi's internals change (or in the classic, non-fullscreen TUI), and callers
// fall back to a full re-render without scrolling.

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

/** Scrolls the first line containing `marker` into view, a third of the way down, unless it's already visible. */
export function reveal(tui: TUI, view: View, marker: string): void {
  const doc = Reflect.get(view, "child");
  if (!isComponent(doc)) return;
  const row = doc.render(view.getContentWidth(tui.terminal.columns)).findIndex((line) => line.includes(marker));
  const height = view.viewportHeight;
  if (row === -1 || (row >= view.scrollTop && row < view.scrollTop + height)) return;
  view.scrollTo(Math.max(0, row - Math.floor(height / 3)), { disableFollow: true });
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
    ["scrollTo", "scrollToEnd", "getContentWidth"].every((m) => typeof Reflect.get(value, m) === "function")
  );
}

function isComponent(value: unknown): value is Component {
  return isObject(value) && typeof Reflect.get(value, "render") === "function";
}

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}
