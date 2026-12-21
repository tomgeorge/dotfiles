/** The text as a Markdown block quote: each line behind "> ", blank lines as ">". */
export function blockquote(text: string): string {
  return text
    .split("\n")
    .map((line) => (line ? `> ${line}` : ">"))
    .join("\n");
}
