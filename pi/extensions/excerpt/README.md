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
reply's whole tree of node types, 13 rows at a time around the selection. The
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

The tree, the moves, the highlight, and the quote come from
[`md-textobjects`](../md-textobjects/README.md), which knows nothing about Pi.
This extension adds the Pi side: the command and leader key, the key bar, and a
Markdown transformer that draws the highlight by wrapping the selected span in
inverse video.

Pi has no API to re-render one message or to scroll the transcript, so
`transcript.ts` finds the reply's Markdown components and asks the fullscreen
TUI for its scroll view. If a Pi upgrade breaks either lookup, picking still
works, but it re-renders the whole transcript and doesn't scroll.

Checks: `node --test pi/extensions/excerpt/*.test.ts pi/extensions/md-textobjects/*.test.ts`
