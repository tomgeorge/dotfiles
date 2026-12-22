-- Clickable UI for Rex blocks: positioned frames, hit regions, pointer capture,
-- selectable text, and buttons.
--
-- rex.tui draws, but keeps no record of where anything went. This module
-- records it during draw, and the block's on.mouse reads that record to route
-- the next event, as immediate-mode GUIs do.
--
--   local ui = require("blocks.lib.ui")
--   draw = function(self, frame)
--     local root = ui.root(self, frame)        -- clears last frame's regions
--     local side, main = root:cut("left", 30)
--     ui.text(self, side, "notes", "Some text to select")
--     ui.button(self, main, 1, 1, "Save", function(self) ... end)
--   end,
--   on = { mouse = ui.mouse },
--
-- Region IDs must stay the same from one draw to the next: a selection or a
-- held button finds its region again by ID.

local M = {}
local S = rex.tui.style

-- Positioned frames ------------------------------------------------------

-- A frame plus its top-left cell in the block, counted from 1 like mouse events.
local Rect = {}
Rect.__index = Rect

local function rect(f, x, y)
  return setmetatable({ f = f, x = x, y = y, width = f.width, height = f.height }, Rect)
end

-- Like frame:cut_<side>(n): returns both parts in screen order, positioned.
function Rect:cut(side, n)
  local a, b = self.f["cut_" .. side](self.f, n)
  if side == "top" or side == "bottom" then
    return rect(a, self.x, self.y), rect(b, self.x, self.y + a.height)
  end
  return rect(a, self.x, self.y), rect(b, self.x + a.width, self.y)
end

function Rect:row(i)
  return rect(self.f:row(i), self.x, self.y + i - 1)
end

-- The part of the rect inside a margin of n cells (or n columns and m rows).
function Rect:inset(n, m)
  m = m or n
  local _, r = self:cut("left", n)
  r = r:cut("right", n) -- the first part, without the right margin
  local _, r2 = r:cut("top", m)
  return (r2:cut("bottom", m))
end

-- Starts a frame: returns the block's frame as a rect and clears the regions
-- the last draw registered.
function M.root(self, frame)
  self.cache.ui_regions = {}
  return rect(frame, 1, 1)
end

-- Regions and pointer routing ---------------------------------------------

-- Registers an area that takes pointer events. handlers has press, move, and
-- release, each called as handler(self, ev, region). Regions registered later
-- are on top, so an overlay drawn last takes the click.
function M.region(self, id, x, y, w, h, handlers)
  local reg = { id = id, x = x, y = y, w = w, h = h }
  for k, v in pairs(handlers) do reg[k] = v end
  table.insert(self.cache.ui_regions, reg)
  return reg
end

local function inside(reg, x, y)
  return x >= reg.x and x < reg.x + reg.w and y >= reg.y and y < reg.y + reg.h
end

local function hit(self, x, y)
  local regs = self.cache.ui_regions or {}
  for i = #regs, 1, -1 do
    if inside(regs[i], x, y) then return regs[i] end
  end
end

local function find(self, id)
  for _, reg in ipairs(self.cache.ui_regions or {}) do
    if reg.id == id then return reg end
  end
end

local function call(self, reg, name, ev)
  if reg and reg[name] then reg[name](self, ev, reg) end
end

-- The block's on.mouse handler. A press goes to the region under the pointer,
-- which then captures the pointer: moves and the release go to it too, even
-- once the pointer leaves it.
function M.mouse(self, ev)
  local captured = self.cache.ui_captured
  if ev.kind == "press" then
    if captured then
      -- The last release happened outside the block and never arrived.
      local last = self.cache.ui_last or ev
      call(self, find(self, captured), "release", { kind = "release", button = ev.button, x = last.x, y = last.y })
    end
    local reg = hit(self, ev.x, ev.y)
    self.cache.ui_captured = reg and reg.id
    call(self, reg, "press", ev)
  elseif captured then
    self.cache.ui_last = ev
    call(self, find(self, captured), ev.kind, ev)
    if ev.kind == "release" then self.cache.ui_captured = nil end
  end
  self:redraw()
end

-- Selectable text --------------------------------------------------------

-- The selected columns of row, or nil. sel has a and b, each { row, col }.
local function selected_cols(sel, row, len)
  if not (sel and sel.b) then return nil end
  local a, b = sel.a, sel.b
  if b.row < a.row or (b.row == a.row and b.col < a.col) then a, b = b, a end
  if row < a.row or row > b.row then return nil end
  local from = row == a.row and a.col or 1
  local to = row == b.row and b.col or len
  return math.max(1, from), math.min(len, to)
end

local function selected_text(sel, lines)
  local out = {}
  for row, line in ipairs(lines) do
    local from, to = selected_cols(sel, row, #line)
    if from and from <= to then out[#out + 1] = line:sub(from, to) end
  end
  return table.concat(out, "\n")
end

-- The text position nearest to cell (x, y), as an editor picks it: below the
-- text is the end of the last line, above it the start of the first, and past
-- a line's end is that line's end.
local function position(reg, x, y)
  local rows = math.max(1, #reg.lines)
  local row = y - reg.y + 1
  if row > rows then return { row = rows, col = math.max(1, #(reg.lines[rows] or "")) } end
  if row < 1 then return { row = 1, col = 1 } end
  local len = #(reg.lines[row] or "")
  return { row = row, col = math.max(1, math.min(math.max(len, 1), x - reg.x + 1)) }
end

local function same(a, b) return a.row == b.row and a.col == b.col end

-- Draws text in r, wrapped to its width, and makes it selectable like an
-- editor: drag to select, shift-click to extend. Releasing copies the
-- selection with self:copy and calls opts.on_copy(self, text) if given.
-- opts: style and selected_style (rex.tui styles), on_copy.
-- shortcut: a cell is one byte, so text must be ASCII; wide characters and
-- accents would put selections off by a cell. Map cells with rex.text.width
-- when a block needs them.
function M.text(self, r, id, text, opts)
  opts = opts or {}
  local style = opts.style or S({})
  local picked = opts.selected_style or S({ reverse = true })
  local lines = {}
  for i, line in ipairs(rex.text.wrap(text, math.max(1, r.width))) do
    if i > r.height then break end
    lines[i] = line
  end

  local sel = self.cache.ui_selection
  local mine = sel and sel.id == id and sel or nil
  for row, line in ipairs(lines) do
    local from, to = selected_cols(mine, row, #line)
    if from and from <= to then
      local x = r.f:print(1, row, style(line:sub(1, from - 1)))
      x = r.f:print(x, row, picked(line:sub(from, to)))
      r.f:print(x, row, style(line:sub(to + 1)))
    else
      r.f:print(1, row, style(line))
    end
  end

  local function finish(block, reg)
    local copied = selected_text(block.cache.ui_selection, reg.lines)
    block:copy(copied)
    if opts.on_copy then opts.on_copy(block, copied) end
  end

  return M.region(self, id, r.x, r.y, r.width, r.height, {
    lines = lines,
    press = function(block, ev, reg)
      local at = position(reg, ev.x, ev.y)
      local cur = block.cache.ui_selection
      if (ev.mods or ""):find("shift") and cur and cur.id == id then
        cur.b = at
        finish(block, reg)
      else
        block.cache.ui_selection = { id = id, a = at }
      end
    end,
    -- Nothing highlights until the pointer leaves the start cell.
    move = function(block, ev, reg)
      local cur = block.cache.ui_selection
      if not (cur and cur.id == id) then return end
      local at = position(reg, ev.x, ev.y)
      cur.b = not same(at, cur.a) and at or nil
    end,
    release = function(block, ev, reg)
      local cur = block.cache.ui_selection
      if not (cur and cur.id == id) then return end
      local at = position(reg, ev.x, ev.y)
      if same(at, cur.a) then
        cur.b = nil
      else
        cur.b = at
        finish(block, reg)
      end
    end,
  })
end

-- The text the last selection in the block copied, or "".
function M.selection(self)
  local sel = self.cache.ui_selection
  local reg = sel and find(self, sel.id)
  return (sel and sel.b and reg) and selected_text(sel, reg.lines) or ""
end

-- Buttons ----------------------------------------------------------------

-- Draws label at (x, y) in r as a button. A click runs on_click(self); as in
-- most UIs, it counts only if the release lands on the button too, so
-- dragging off cancels it. While held, the button shows opts.pressed_style.
-- opts: style, pressed_style, id (defaults to label).
function M.button(self, r, x, y, label, on_click, opts)
  opts = opts or {}
  local id = opts.id or label
  local held = self.cache.ui_captured == id and self.cache.ui_over == id
  local style = held and (opts.pressed_style or S({ reverse = true })) or (opts.style or S({ reverse = true }))
  r.f:print(x, y, style(label))
  return M.region(self, id, r.x + x - 1, r.y + y - 1, rex.text.width(label), 1, {
    press = function(block) block.cache.ui_over = id end,
    move = function(block, ev, reg) block.cache.ui_over = inside(reg, ev.x, ev.y) and id or nil end,
    release = function(block, ev, reg)
      block.cache.ui_over = nil
      if inside(reg, ev.x, ev.y) then on_click(block) end
    end,
  })
end

return M
