import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { boxTable, wrap, type Row } from "./format.ts";

type Paint = { accent(s: string): string; dim(s: string): string };
type KeyId = "tui.select.up" | "tui.select.down" | "tui.select.confirm" | "tui.select.cancel";
type Keys = { matches(data: string, id: KeyId): boolean };

/** What the dialog shows: a heading, an optional one-line summary, and the argument rows. */
export type Call = { title: string; summary?: string; rows: Row[] };

// Allow comes first and starts focused, so Enter allows, as ask_user_question's
// first option would.
const CHOICES = [
  { label: "Allow", ok: true },
  { label: "Deny", ok: false },
] as const;

/**
 * The confirm dialog as a TUI component, laid out like ask_user_question: the
 * call, then numbered Allow/Deny rows. Up/down move, Enter picks the focused
 * row, a digit picks its row, and Esc denies. It renders at whatever width Pi
 * gives it, so the table re-wraps on resize.
 */
export function confirmComponent(
  call: Call,
  paint: Paint,
  keys: Keys,
  done: (ok: boolean) => void,
  rerender: () => void = () => {},
) {
  let focused = 0;
  const focus = (i: number) => {
    focused = Math.max(0, Math.min(CHOICES.length - 1, i));
    rerender();
  };
  return {
    render(width: number): string[] {
      const inner = Math.max(1, width - 2);
      const text = (s: string) => wrap(s, inner, visibleWidth).map((l) => ` ${l}`);
      const choices = CHOICES.map((c, i) =>
        i === focused ? paint.accent(`❯ ${i + 1}. ${c.label}`) : `  ${i + 1}. ${c.label}`,
      );
      return [
        paint.dim("─".repeat(width)),
        ...text(call.title).map(paint.accent),
        ...(call.summary ? text(call.summary).map(paint.dim) : []),
        "",
        ...boxTable(call.rows, inner, visibleWidth).map((l) => ` ${l}`),
        "",
        ...choices,
        "",
        paint.dim(" ↑↓ select · enter confirm · esc deny"),
        paint.dim("─".repeat(width)),
      ];
    },
    handleInput(data: string) {
      const digit = CHOICES.findIndex((_, i) => data === String(i + 1));
      if (digit !== -1) done(CHOICES[digit].ok);
      else if (keys.matches(data, "tui.select.up")) focus(focused - 1);
      else if (keys.matches(data, "tui.select.down")) focus(focused + 1);
      else if (keys.matches(data, "tui.select.confirm")) done(CHOICES[focused].ok);
      else if (keys.matches(data, "tui.select.cancel")) done(false);
    },
    invalidate() {},
  };
}

/** Asks with the table dialog in the TUI; RPC clients get the plain confirm with the same table as text. */
export async function askToAllow(ctx: ExtensionContext, call: Call): Promise<boolean> {
  if (ctx.mode === "tui") {
    return ctx.ui.custom<boolean>(
      (tui, theme, keybindings, done) =>
        confirmComponent(
          call,
          { accent: (s) => theme.fg("accent", theme.bold(s)), dim: (s) => theme.fg("dim", s) },
          keybindings,
          done,
          () => tui.requestRender(),
        ),
      // Custom components don't report program status on their own; without this,
      // Rex's tab marker and Activity sidebar never show pi waiting on the prompt.
      { blocked: { kind: "permission", message: call.title } },
    );
  }
  const body = [call.summary, boxTable(call.rows, 80).join("\n")].filter((s) => s).join("\n\n");
  return ctx.ui.confirm(call.title, body);
}
