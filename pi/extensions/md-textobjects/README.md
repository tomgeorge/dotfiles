# md-textobjects

Textobjects for Markdown: a tree of selectable spans over a Markdown string,
and moves over it, in the spirit of tree-sitter textobjects. The `excerpt`
extension uses it to select part of a reply in place.

This is not an extension. It has no `index.ts` and isn't in the extension list in
`nix/modules/features/pi.nix`, so Pi never loads it. Extensions import its files
by relative path (`../md-textobjects/outline.ts`). Nothing here imports from Pi
or from an extension, and the only outside dependency is `marked`'s types.

| File | What |
|---|---|
| `outline.ts` | `outline(src, lex)` builds the tree. `textOf(src, node)` gives the text a node stands for. |
| `cursor.ts` | `flatten` the tree, then `first`, `step`, `expand`, and `shrink` move a cursor over it. `moves` says where each move would go. |
| `highlight.ts` | `highlight(src, span, mark)` wraps a span in marks and keeps the Markdown's structure. |
| `quote.ts` | `asQuote(text, draft)` turns a selection into a `>` quote to paste into a draft. |
| `table.ts` | Table cells and separator rows, shared by the outline and the highlight. |

## The tree

Every node is a `[start, end)` span of the source. The node kinds, from
outermost to innermost:

- `message`: the whole string.
- `section`: a heading and the blocks after it, up to the next heading of the
  same or a higher level.
- Blocks: `heading`, `paragraph`, `list`, `table`, `code`, and `blockquote`.
- Parts: `item` (list item), `row` (table row), and `line` (code line).
- `sentence`, from `Intl.Segmenter`.
- `cell` (table cell).

Block quotes and list items hold blocks of their own, so the tree has the same
nesting as tree-sitter-markdown's. A block quote or list item with one paragraph
holds that paragraph's sentences directly. Syntax that isn't worth quoting, such
as list markers, quote markers, table separator rows, and code fences, isn't
part of any node.

The caller passes in the lexer, any function that returns `marked` block tokens.
Inside Pi, use the `Marked` that pi-tui re-exports:

```ts
import { Marked } from "@earendil-works/pi-tui";
import { outline } from "../md-textobjects/outline.ts";

const tree = outline(src, (s) => new Marked().lexer(s));
```

## Moves

- `step` moves to the next or previous node of the same level in document order.
  Sentences, table rows, and code lines count as one level, the reading units,
  so moving sentence by sentence doesn't skip a table. Stepping skips the
  current node's descendants and ancestors.
- `expand` moves out to the nearest ancestor that covers more text.
- `shrink` moves back to the node expanded from, or into the first child that
  covers less text.

Checks: `node --test pi/extensions/md-textobjects/*.test.ts`. The tests load
`marked` from the Pi install on `PATH`, since this repo has no `node_modules`.
