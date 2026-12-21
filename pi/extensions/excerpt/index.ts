import { copyToClipboard, type ExtensionAPI, type SessionEntry } from "@earendil-works/pi-coding-agent";
import { Marked } from "@earendil-works/pi-tui";
import { contributeLeader } from "../vi-mode/leaderContract.ts";
import { barComponent, type Picked } from "./bar.ts";
import { flatten } from "./cursor.ts";
import { highlight, type Mark, type Span } from "./highlight.ts";
import { outline, textOf } from "./outline.ts";
import { findTranscript, reveal } from "./transcript.ts";

const MARK: Mark = { on: "\x1b[7m", off: "\x1b[27m" };
const USAGE = "Usage: /excerpt [n], where n counts replies back from the latest (default 1)";

export default function (pi: ExtensionAPI) {
  // The reply being picked from and its selected span; the transformer draws it in the transcript.
  let selection: { text: string; span: Span } | undefined;

  pi.registerMarkdownTransformer(
    (markdown) => (selection && markdown === selection.text ? highlight(markdown, selection.span, MARK) : markdown),
    { messageTypes: ["assistant"] },
  );

  contributeLeader(pi.events, "excerpt", [
    { id: "excerpt.pick", path: [{ key: "r", label: "reply excerpt" }], command: { name: "excerpt" } },
  ]);

  pi.registerCommand("excerpt", {
    description: "Select a sentence, item, block, or section of a reply to quote or copy",
    handler: async (args, ctx) => {
      if (ctx.mode !== "tui") {
        ctx.ui.notify("/excerpt needs the interactive TUI", "warning");
        return;
      }
      const back = args.trim() === "" ? 1 : Number(args.trim());
      if (!Number.isInteger(back) || back < 1) {
        ctx.ui.notify(USAGE, "warning");
        return;
      }
      const text = replies(ctx.sessionManager.getBranch()).at(-back);
      if (text === undefined) {
        ctx.ui.notify(back === 1 ? "No reply to excerpt yet" : `There are fewer than ${back} replies`, "warning");
        return;
      }
      const entries = flatten(outline(text, (s) => new Marked().lexer(s)));

      const picked = await ctx.ui.custom<Picked>((tui, theme, keys, done) => {
        const transcript = findTranscript(tui, text);
        const following = transcript.view?.isFollowingEnd ?? false;
        const redraw = () => {
          if (transcript.replies.length > 0) transcript.replies.forEach((c) => c.invalidate());
          else tui.invalidate();
          if (selection && transcript.view) reveal(tui, transcript.view, MARK.on);
          tui.requestRender();
        };
        return barComponent({
          entries,
          paint: { accent: (s) => theme.fg("accent", theme.bold(s)), dim: (s) => theme.fg("dim", s) },
          keys,
          select: (node) => {
            selection = { text, span: node };
            redraw();
          },
          done: (result) => {
            selection = undefined;
            redraw();
            if (following) transcript.view?.scrollToEnd();
            done(result);
          },
        });
      });

      if (picked?.action === "quote") ctx.ui.pasteToEditor(asQuote(textOf(text, picked.node)));
      if (picked?.action === "copy") {
        try {
          await copyToClipboard(textOf(text, picked.node));
          ctx.ui.notify("Copied", "info");
        } catch (error) {
          ctx.ui.notify(`Copy failed: ${error instanceof Error ? error.message : String(error)}`, "error");
        }
      }
    },
  });
}

/**
 * Each text part of each assistant reply on the branch, oldest first, trimmed
 * as Pi trims it before rendering, so it matches what the transformer sees.
 */
function replies(branch: readonly SessionEntry[]): string[] {
  return branch.flatMap((entry) => {
    if (entry.type !== "message" || entry.message.role !== "assistant") return [];
    return entry.message.content.flatMap((part) => (part.type === "text" && part.text.trim() ? [part.text.trim()] : []));
  });
}

// A trailing blank line ends the quote, so what's typed next isn't swallowed into it.
function asQuote(text: string): string {
  return `${text.split("\n").map((line) => (line ? `> ${line}` : ">")).join("\n")}\n\n`;
}
