# Custom Rex blocks

A Rex block is one pane in a window. Most blocks are terminals, but Rex Server
1.1 lets you write your own block types in Lua. Rex runs each Lua plugin as a
separate process with its own Lua VM. Your code draws the pane and handles
keys, saved state, timers, and methods that other programs can call.

This guide covers the Lua block API as it works in Rex 1.1.0-preview.2 (API
revision 64). Superlogical hasn't documented the API yet, so most of this guide
comes from testing against that build. Expect changes before 1.1 ships. See
[Sources](#sources) for where each part comes from.

The examples live in `rex/blocks/`:

- [`counter.lua`](blocks/counter.lua): the smallest useful block, with keys, state,
  and a method.
- [`todoist.lua`](blocks/todoist.lua): a fake Todoist "Today" list, with a list
  widget, styles, key hints, an input prompt, and two methods.
- [`prs.lua`](blocks/prs.lua): a thin client for `gh search prs --author @me`. An
  action in `init.lua` picks a repository with `rex.ui.pick` and passes it to
  the block in `options`. The block runs `gh` with `rex.exec` from timers and
  key handlers.
- [`playground.lua`](blocks/playground.lua): a tour of everything the library
  draws, after [lipgloss's demo](https://github.com/charmbracelet/lipgloss):
  tabs, gradients, a dialog, all three color modes, text attributes, lists, a
  text view, spinners, progress bars, half-block plasma, and frame layout,
  animated at about 16 frames a second.
- [`lib/ui.lua`](blocks/lib/ui.lua): a shared module for clickable UIs:
  positioned frames, hit regions, pointer capture, selectable text, and
  buttons. See [Build clickable UIs](#build-clickable-uis).

## How the pieces fit

```
init.lua                      rex.plugin{ name, module }  ──► starts a plugin process
  └─ counter.lua (module)     rex.block_type{ ... }       ──► registers a flavor
                                                            ▼
rex block new com.tom.demo.counter                        a block of that flavor
```

1. `init.lua` declares a plugin with `rex.plugin`. The server starts one
   process for it and loads the named module.
2. The module calls `rex.block_type` once for each block type. The name
   becomes a flavor, and the part before the last dot becomes the creator.
   For example, `com.tom.demo.counter` has the creator `com.tom.demo` and
   appears in `rex block types`.
3. Each block you open gets its own `self`, with saved `self.state`. Rex calls
   `draw` whenever it needs a frame.

## Set up a plugin

In `init.lua`, declare the plugin:

```lua
if rex.plugin then -- Rex 1.0 servers have no rex.plugin
  rex.plugin({ name = "demo", module = "blocks.counter" })
end
```

The fields work as follows:

- `name` identifies the plugin in logs and in `server.plugin_restart`.
- `module` is a Lua module name, found through `package.path`. By default,
  that's the directory of `init.lua`. Dots mean subdirectories, so
  `"blocks.counter"` loads `~/.config/rex/blocks/counter.lua`.

`rex.plugin` works only while the server's `init.lua` loads. A plugin can also
be an external program, declared with `command` instead of `module`; this
guide covers only Lua.

After you change `init.lua`, run `rex config reload`. To list the plugins the
server found, run `rex config check`:

```
plugins: 1
  demo: Lua module blocks.counter, /Users/you/.config/rex/blocks/counter.lua (init.lua:23)
```

## Declare a block type

```lua
rex.block_type({
  name = "com.tom.demo.counter", -- lowercase dotted labels; the last is the flavor
  title = "Counter",             -- shown in `rex block types`
  draw = function(self, frame) ... end,
  keys = { ["+"] = function(self) ... end },
  methods = { add = { ... } },
  on = { resize = function(self, ev) ... end },
  description = "…",                 -- shown in `rex block types`
  options = { repo = "string?" },    -- the options schema; see Methods for types
  events = { bumped = { n = "integer" } }, -- events that self:emit may send
})
```

`rex.block_type` takes one table. If you pass the name as a separate first
argument, it fails with `expected a table, got string`. Rex ignores unknown
fields and logs a warning. That includes `init` and `start`, because there's
no hook that runs when a block is created.

`options` declares what a block accepts when it's created. Rex rejects a
`session.new_block` or `rex.layout.block` call whose options don't match, for
example one with an unknown option.

## The `self` object

| Member | Description |
| --- | --- |
| `self.state` | A table saved with the block. It survives plugin restarts, file reloads, and server restarts. It holds only values that encode as JSON. A new block starts with `{}`. |
| `self.cache` | A table for the current process only. Rex clears it when the plugin restarts. Keep timer handles and other values that can't be saved here. |
| `self.id` | The block ID, such as `block:01a2…`. |
| `self.options` | The `options` given when the block was created, as in `rex.layout.block{ flavor = …, options = {…} }`. |
| `self:redraw()` | Asks Rex to call `draw` again. Call it after you change state. |
| `self:set_title(s)` | Sets the block's title, which `rex block call title` reads back. |
| `self:every(secs, fn)` | Calls `fn` every `secs` seconds. Returns a handle with `:stop()`. |
| `self:after(secs, fn)` | Calls `fn` once after `secs` seconds. |
| `self:input{ title = "…" }` | Shows a prompt and waits. Returns the text, or `nil` if the user cancels. |
| `self:emit(name, fields)` | Sends an event declared in `events`. It can't run in `draw`. |
| `self:copy(s)`, `self:close()` | Exist but are untested: copy to the clipboard, and close the block. |

`self:input` pauses the callback until the user answers. You can't call it
inside `pcall`, a metamethod, an iterator, or `draw`.

Because no hook runs at creation, start timers from `draw` the first time it
runs. Keep the handle in `self.cache`, so that a restarted plugin starts a new
timer:

```lua
draw = function(self, frame)
  if not self.cache.timer then
    self.cache.timer = self:every(1, function() self:redraw() end)
  end
  frame:print(1, 1, os.date("%H:%M:%S"))
end,
```

## Drawing

`draw(self, frame)` paints the whole block each time. It can't wait or send
events. Coordinates start at 1: `frame:print(1, 1, …)` is the top-left cell,
and `x = 0` cuts off the first character.

| Call | Description |
| --- | --- |
| `frame.width`, `frame.height` | The size in cells. |
| `frame:print(x, y, ...)` | Prints strings, numbers, or styled spans, one after another. Returns the column after the last character, so you can continue the line from there. |
| `frame:print_right(y, ...)` | Prints flush right on row `y`. |
| `frame:fill([style])` | Clears the frame, or fills it with a style. |
| `frame:cut_top(n)` | Splits off `n` rows. Returns `top, rest`. |
| `frame:cut_bottom(n)` | Splits off `n` rows. Returns `rest, bottom`. |
| `frame:cut_left(n)`, `frame:cut_right(n)` | Split off `n` columns. Return `left, right`. |
| `frame:row(i)` | Returns the one-row frame at row `i`. |
| `frame:list{ … }` | Draws rows with a selection. See [Lists](#lists). |
| `frame:hints{ { key = "q", label = "quit" }, … }` | Draws a key-hint bar: `q quit · …`. Returns an object whose `:at(x)` names the hint at column `x`. |
| `frame:text_view(v)` | Draws a `rex.tui.text_view`. See [Text views and fields](#text-views-and-fields). |
| `frame:field(f)` | Draws a `rex.tui.field`, a one-line text field. |
| `frame:apply(style)` | Exists, and takes a style; untested. |

The `cut_*` calls return their two frames in screen order: top before bottom,
and left before right. They don't change `frame`. Each returned frame has its
own coordinates, starting at 1:

```lua
local head, rest = frame:cut_top(1)
local body, foot = rest:cut_bottom(1)
head:print(1, 1, "Title")
foot:hints({ { key = "q", label = "quit" } })
```

### Styles

`rex.tui.style{ … }` takes `fg`, `bg`, `bold`, `dim`, `italic`, `reverse`,
`underline`, `strikethrough`, and `link`, a URL that makes the text a terminal
hyperlink. A color is a name such as `"red"` or `"bright_red"`, a 256-color
number such as `208`, `"#rrggbb"`, or `{ light = c, dark = c }`. Call a style
with text to get a span. Spans don't concatenate with `..`, so pass them to
`print` as separate arguments:

```lua
local warn = rex.tui.style({ fg = "red", bold = true })
frame:print(1, 1, warn("p1"), " Ship it")
```

### Lists

```lua
body:list({
  items = { { "○", "Book dentist", "p3" }, { "✓", "Ship block", "p1" } },
  columns = { 1, "auto", 2 },       -- for each column: a width, "auto", or a table
  selected = self.state.sel,        -- index of the highlighted row, from 1
  selected_style = rex.tui.style({ reverse = true }),
})
```

An item is a string or a table of cells, and each cell is a string, a number,
or a span. Rows with more than one cell need `columns`. A column given as a
table takes `width`, `min_width`, `max_width`, and `align` (`"left"` or
`"right"`). The list highlights the selected row but doesn't move the
selection, so track `selected` in your key handlers.

`frame:list` returns a list object. Keep it in `self.cache` and use it to
move the selection and to keep the scroll position between draws:

| Member | Description |
| --- | --- |
| `list:move(selected, n)` | Returns `selected` moved by `n` rows, clamped to the list. |
| `list:at(x, y)` | Returns the index of the item at cell `(x, y)`, such as for a mouse click. |
| `list:scroll(n)` | Scrolls the list. |
| `list.top`, `list.height` | The first visible item, and the visible row count. |

Pass the previous draw's list back as `last` to keep its scroll position:

```lua
self.cache.list = body:list({ items = rows, selected = self.state.sel, last = self.cache.list })
-- in a key handler:
self.state.sel = self.cache.list:move(self.state.sel, 1)
```

### Text views and fields

`rex.tui.text_view{ text = s, wrap = true, line_numbers = true }` makes a
scrollable view of a long string. Keep it in `self.cache`, call
`view:scroll(n)` to move it, and draw it each time with
`frame:text_view(view)`. `view.text` holds the text.

`rex.tui.field{ text = "draft" }` makes a text field. `field:insert(s)` adds
text, and `field.text` reads it back. `field:key(ev)` and `view:key(ev)` take
a key event, but in this build no callback receives raw key events: key
handlers get only `self`. For typed text, use `self:input`.

### Text helpers

`rex.text` measures strings by display width, so wide characters such as
`猫` and `🍥` count as two cells:

- `width(s)` returns the width in cells.
- `pad(s, n)` pads on the right to `n` cells.
- `truncate(s, n)` and `truncate_left(s, n)` cut to `n` cells from the end or
  the start.
- `wrap(s, n)` returns a table of lines at most `n` cells wide.

### Animation

Draw from a timer: `self:every(seconds, fn)` that changes state and calls
`self:redraw()`. A 0.03-second timer ran at about 34 frames a second in
testing. For gradients, compute `"#rrggbb"` colors in Lua; for twice the
vertical resolution, print `▀` with the top pixel's color as `fg` and the
bottom pixel's as `bg`. `playground.lua` has helpers for both, and twelve
spinners.

## Keys

```lua
keys = {
  j = function(self) ... end,
  down = function(self) ... end,
  ["+"] = function(self) ... end,
  ["ctrl+x"] = function(self) ... end,
},
```

A key name is a character or a name such as `up`, `down`, `enter`, or
`escape`, with optional modifiers such as `ctrl+`. Rex ignores an unknown name
and logs a warning. A handler receives only `self`. If a handler raises an
error, the block shows the error and its traceback across the bottom rows.

## Methods

Methods let shells, scripts, and other blocks control a block:

```lua
methods = {
  add = {
    description = "Add a task",
    args = { content = "string", priority = "integer?" }, -- ? marks optional
    run = function(self, args)
      ...
      return { count = #self.state.tasks } -- the JSON result
    end,
  },
},
```

To call a method, give the method name first and the block in `-b`:

```sh
rex block call add '{"content": "Buy milk"}' -b <block>
```

The argument types are the same as for `rex.action`: `string`, `number`,
`integer`, `boolean`, `object`, `array`, and `any`. Always declare `args`: a
method written as a plain function receives `{}`, whatever you send. Methods
also appear server-wide as `<creator>.<method>`, such as `com.tom.demo.add`,
in `rex api list`.

A block keeps the method list it had when it was created. After you add a
method, open a new block to call it.

## Events

`on = { name = function(self, ev) end }` accepts only `focus`, `mouse`,
`paste`, `resize`, and `block_closed`. Rex ignores any other name and logs
`a block never receives this event`. The `resize` handler receives
`{ width = …, height = … }`.

### Mouse events

The Rex app sends a block's `on.mouse` handler a table like
`{ kind = "press", button = "left", x = 12, y = 4, mods = "" }`:

- `kind` is `press`, `release`, or `move`. The app sends `move` while a button
  is held, so a drag is a press, moves, and a release.
- `x` and `y` are the cell in the block, counted from 1, as frame coordinates
  are.
- `mods` names held modifier keys. Shift-click selection in `lib/ui.lua`
  assumes that it contains `shift`; that's untested.
- A release outside the block never arrives.

Events sent through the server API (`block.event`) behave differently from a
real mouse: in testing, a release arrived as `kind = "press"`, and motion
didn't arrive. Test with the mouse.

## Build clickable UIs

`rex.tui` draws, but keeps no record of where anything went, so a block can't
tell what a click landed on. [`blocks/lib/ui.lua`](blocks/lib/ui.lua) keeps
that record. Load it from any block module with
`local ui = require("blocks.lib.ui")`. It provides the following primitives:

| Primitive | What it does |
| --- | --- |
| `ui.root(self, frame)` | Starts a draw. Returns the block's frame as a *rect*: a frame plus its top-left cell in the block. Clears the regions the last draw registered. |
| `rect:cut(side, n)`, `rect:row(i)`, `rect:inset(n[, m])` | Split a rect as `frame:cut_*` does, keeping each part's position. `rect.f` is the frame to draw into. |
| `ui.region(self, id, x, y, w, h, handlers)` | Registers an area that takes `press`, `move`, and `release`. Regions registered later are on top. |
| `ui.mouse` | The block's `on.mouse` handler. A press goes to the region under the pointer, which captures the pointer: moves and the release go to it even after the pointer leaves. |
| `ui.text(self, rect, id, text, opts)` | Draws wrapped text that you select like an editor: drag, or click then shift-click. The selection stays inside the region, and releasing copies it to the clipboard. |
| `ui.button(self, rect, x, y, label, on_click, opts)` | A button that runs `on_click` if the press and the release both land on it. |
| `ui.selection(self)` | The selected text. |

A block that uses it looks like this:

```lua
local ui = require("blocks.lib.ui")

rex.block_type({
  name = "com.example.notes",
  title = "Notes",
  draw = function(self, frame)
    local root = ui.root(self, frame)
    local side, main = root:cut("left", 30)
    ui.text(self, side, "notes", "Text you can select with the mouse.")
    ui.button(self, main, 2, 1, " Save ", function(block) block.state.saved = true end)
  end,
  on = { mouse = ui.mouse },
})
```

The module follows the immediate-mode pattern. Each draw records the regions
it draws, and the next mouse event is read against that record. IDs must stay
the same between draws, because a selection or a held button finds its region
again by ID. The playground's Layout tab and its dialog buttons use the
module.

The module doesn't have keyboard focus for regions, scrolling for each
region, or wheel events. In testing, no wheel event reached Lua. Selection
counts one byte as one cell, so it supports ASCII text only.

## Open a block

From a shell, create a block and place it:

```sh
rex block types                                  # check that the flavor is available
rex block new com.tom.todoist.today              # detached, not on screen
rex move "$(rex block new com.tom.todoist.today)" right "$REX_BLOCK" --ratio 30
```

`rex split` creates only terminals. To open a block with a key, define an
action that calls `rex.session.new_split`. In this repository, `alt+cmd+o`
runs an action in `init.lua` that lists every plugin block type from
`block_creator.list`, so a new block appears there without its own binding. To configure
the block, pass `options` in `rex.layout.block`, and read them in the block as
`self.options`. A block can't show the command palette, but an action can, so
ask with `rex.ui.pick` or `rex.ui.input` in the action and pass the answer in
`options`:

```lua
rex.action({
  name = "open_todoist",
  title = "Open Todoist",
  run = function(ctx)
    local _, err = rex.session.new_split({
      session_id = ctx.session_id,
      direction = "horizontal", -- side by side
      side = "after",           -- new block on the right
      ratio = 0.65,             -- the existing block's share
      focus = true,
      layout = rex.layout.block({ flavor = "com.tom.todoist.today" }),
    })
    if err then error(err) end
  end,
})
rex.bind("alt+cmd+t", "open_todoist")
```

## Develop and debug

- **Reloads:** Saving a module restarts its plugin. Blocks save first and
  return with their state. In testing, a save sometimes didn't trigger a
  reload. To force one, run
  `rex api call server.plugin_restart '{"name":"demo"}'`.
- **Logs:** The server log gets warnings about unknown fields and bad keys,
  plus draw errors, tagged with the plugin name and `source=file.lua:line`.
  `rex.log("msg")` writes there too. For a detached server, run
  `rex server logs`.
- **Errors on screen:** A failed `draw` replaces the block with the error and
  traceback. A failed key handler shows them across the bottom rows.
- **Screen contents:** `rex capture -b <block>` prints a block as text, and
  `--format vt` keeps the styles.
- **Scripted input:** `rex block send-key j x -b <block>` presses keys, and
  `rex block send "text" -b <block>` types into a prompt. A detached block
  draws nothing until it has a size, so give it one with
  `rex block call resize '{"columns":60,"rows":10}' -b <block>`.
- **A scratch server:** Run a second server with its own socket and
  configuration, so that mistakes don't touch your sessions:

  ```sh
  rex server run --listen unix:///tmp/lab/s.sock --state-dir /tmp/lab/state \
    --config /tmp/lab/init.lua &
  R="rex -S unix:///tmp/lab/s.sock --autostart=false"
  $R new lab && $R block new com.tom.demo.counter -s lab
  ```

- **Undocumented fields:** The warning `ignored unknown fields: "x"` names the
  fields a call doesn't accept, which helps you work out an undocumented
  signature. Rex logs the same warning from one line of code only once.

## Known issues

- Rex runs GopherLua, not the reference Lua. For example, `os.date("%a")`
  returns `mon`, not `Mon`.
- `string.gsub` returns two values. Wrap the call in parentheses before you
  pass it to a style or to `print`, or the count becomes an extra argument.
- `rex.exec` uses the server's environment. The Rex app's server runs with
  `PATH=/usr/bin:/bin:/usr/sbin:/sbin`, so pass `env = { PATH = … }` to find
  nix-installed programs such as `gh`, as `prs.lua` does. `draw` can't run
  commands, so run them from timers or key handlers.
- Rex 1.0 servers have no `rex.plugin`, so guard the call when hosts that
  share `init.lua` run different versions.
- In this repository, on Macs, `~/.config/rex/init.lua` and
  `~/.config/rex/blocks/` are live symlinks into the checkout (see
  `nix/modules/features/rex.nix`). To add a block, put the module in
  `rex/blocks/`, `git add` it, declare it in `init.lua`, and run
  `rex config reload`. No rebuild is needed.

## Sources

- Mitchell Hashimoto's announcement of Lua blocks in Rex Server 1.1, which
  describes the JSON-over-HTTP block protocol and the one process per Lua
  plugin: <https://x.com/mitchellh/status/2135149987374027048>
- The Rex Lua API reference, for `rex.action`, `rex.session`, `rex.layout`,
  and `rex.block`: <https://www.superlogical.com/rex/docs/reference/lua>
- Rex Lua scripts: <https://www.superlogical.com/rex/docs/automate/lua-scripts>
- The Rex configuration file: <https://www.superlogical.com/rex/docs/customize/config>
- Rex custom actions: <https://www.superlogical.com/rex/docs/customize/actions>
- Rex CLI commands: <https://www.superlogical.com/rex/docs/reference/cli>
- The server's own API descriptions, from `rex api list` and
  `rex api describe session.new_split`.
- Tests of everything about `rex.block_type`, `self`, frames, styles, lists,
  keys, methods, and events against `rex 1.1.0-preview.2` (commit `be7e4dfe`,
  built 2026-12-21) on a scratch server. Field names and argument orders came
  from the error and warning messages in the server binary (read with
  `strings`), and running code confirmed them.
