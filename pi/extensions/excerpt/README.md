# excerpt

Selects part of a reply in place, the way tree-sitter textobjects select code.
You can then quote the selection into the prompt or copy it.

```text
/excerpt        # the latest reply
/excerpt 3      # three replies back
SPC r           # vi-mode leader, from NORMAL mode
```

The selection is highlighted in the transcript, and the transcript scrolls to
keep it in view. While you pick, a key bar replaces the editor. It shows the
reply's whole tree of node types, 10 rows at a time around the selection. The
selection is marked with ▶, and each key appears beside the row it would move to:

| Key | Action |
|---|---|
| `j` / `k` | Move to the next or previous node at the same level, across parents. |
| `h` or `+` | Expand to the enclosing node. |
| `l` or `-` | Shrink back to the previous node, or into the first child. |
| `Enter` | Insert the selection as a `>` quote at the cursor. |
| `y` | Copy the selection. |
| `Esc` or `q` | Cancel. |

The levels, from outermost to innermost, are the reply, sections (a heading and
the blocks after it), blocks (paragraphs, lists, tables, code, block quotes, and
headings), parts (list items, table rows, and code lines), sentences, and table
cells. Block quotes and list items hold blocks of their own, so a list item can
contain paragraphs, a nested list, or code, as in tree-sitter-markdown's tree.
A list item or block quote with one paragraph goes straight to its sentences.

At sentence level, `j` and `k` also stop on table rows and code lines, so moving
sentence by sentence doesn't skip them. At other levels, `j` moves past the
selected node's contents: from a list, it goes to the block after the list.

The tree is built from the reply's Markdown source: blocks from the `marked`
lexer that pi-tui re-exports, and sentences from `Intl.Segmenter`. Every node is
a `[start, end)` span of the source, so highlighting and quoting copy it
exactly. Syntax that isn't worth quoting, such as list markers, quote markers,
table separator rows, and code fences, isn't part of any node.

| File | What |
|---|---|
| `outline.ts` | Turns Markdown into the tree, and gives the text a node stands for |
| `syntax.ts` | The Markdown syntax the outline and the highlight share: list and quote markers, fences, and table cells |
| `index.ts` | The command, the leader key, the Markdown transformer that draws the highlight, copying, and pasting |
| `bar.ts` | The key bar: key handling and the drawn tree |
| `cursor.ts` | The moves over the tree, and where each key would go |
| `highlight.ts` | Marks the selected span in the reply's Markdown without changing its structure |
| `paste.ts` | The selection as a `>` quote, fitted to the editor's draft |
| `transcript.ts` | Pi internals: re-rendering one reply and scrolling to the selection |

Pi has no API to re-render one message or to scroll the transcript, so
`transcript.ts` finds the reply's Markdown components and asks the fullscreen
TUI for its scroll view. If a Pi upgrade breaks either lookup, picking still
works, but it re-renders the whole transcript and doesn't scroll.

Checks: `node --test pi/extensions/excerpt/*.test.ts`. The tests load `marked`
from the Pi install on `PATH`, since this repo has no `node_modules`.
