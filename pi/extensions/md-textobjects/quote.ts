/**
 * The selection as a Markdown block quote, ready to paste at the cursor. A
 * draft that doesn't end on a fresh line gets a newline first, so the quote
 * never joins what you typed. A trailing blank line ends the quote, so what's
 * typed next isn't swallowed into it.
 */
export function asQuote(text: string, draft: string): string {
  // shortcut: Pi exposes no editor cursor, so this assumes the cursor sits at
  // the end of the draft; read the editor's cursor if quoting mid-draft matters.
  const lead = draft === "" || draft.endsWith("\n") ? "" : "\n";
  const quoted = text
    .split("\n")
    .map((line) => (line ? `> ${line}` : ">"))
    .join("\n");
  return `${lead}${quoted}\n\n`;
}
