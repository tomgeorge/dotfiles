-- A tour of everything the block TUI library can draw, after lipgloss's demo:
-- tabs, gradients, a dialog, colors, text attributes, lists, a text view,
-- spinners and animation, and frame layout. Open it from alt+cmd+o.
-- See ../BLOCKS.md for how the block API works.

local ui = require("blocks.lib.ui")
local S = rex.tui.style
local rep, floor, sin = string.rep, math.floor, math.sin
local width = rex.text.width

local TICK = 0.06 -- seconds per animation frame, about 16 fps
local PAGES = { "Lip Gloss", "Color", "Type", "Lists", "Motion", "Layout" }

local PINK, PURPLE, VIOLET = "#F25D94", "#874BFD", "#7D56F4"
local GREEN, GREY, INK = "#43BF6D", "#888B7E", "#FFFDF5"

-- Colors ----------------------------------------------------------------

local function hex(r, g, b)
  local function c(v) return math.max(0, math.min(255, floor(v + 0.5))) end
  return string.format("#%02x%02x%02x", c(r), c(g), c(b))
end

local function rgb(h)
  return tonumber(h:sub(2, 3), 16), tonumber(h:sub(4, 5), 16), tonumber(h:sub(6, 7), 16)
end

-- Mixes two "#rrggbb" colors; t from 0 (a) to 1 (b).
local function mix(a, b, t)
  local r1, g1, b1 = rgb(a)
  local r2, g2, b2 = rgb(b)
  return hex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t)
end

-- h in degrees, s and l from 0 to 1.
local function hsl(h, s, l)
  h = (h % 360) / 30
  local a = s * math.min(l, 1 - l)
  local function f(n)
    local k = (n + h) % 12
    return (l - a * math.max(-1, math.min(k - 3, 9 - k, 1))) * 255
  end
  return hex(f(0), f(8), f(4))
end

-- Drawing helpers --------------------------------------------------------

local function center_x(f, text)
  return math.max(1, floor((f.width - width(text)) / 2) + 1)
end

local function box(f, x, y, w, h, st, title)
  f:print(x, y, st("╭" .. rep("─", w - 2) .. "╮"))
  for i = 1, h - 2 do
    f:print(x, y + i, st("│"))
    f:print(x + w - 1, y + i, st("│"))
  end
  f:print(x, y + h - 1, st("╰" .. rep("─", w - 2) .. "╯"))
  if title then f:print(x + 2, y, st(" " .. title .. " ")) end
end

-- Prints text one character at a time, each in the color color_at(i, n) gives.
local function gradient_text(f, x, y, text, color_at, extra)
  local chars = {}
  for ch in text:gmatch("[%z\1-\127\194-\244][\128-\191]*") do chars[#chars + 1] = ch end
  for i, ch in ipairs(chars) do
    local st = { fg = color_at(i, #chars) }
    for k, v in pairs(extra or {}) do st[k] = v end
    x = f:print(x, y, S(st)(ch))
  end
  return x
end

-- One cell of two vertical "pixels": ▀ in the top color over the bottom one.
local function pixel_pair(f, x, y, top, bottom)
  f:print(x, y, S({ fg = top, bg = bottom })("▀"))
end

local function tabs(f, active)
  local line = S({ fg = PURPLE })
  f:print(1, 3, line(rep("─", f.width)))
  local x = 2
  for i, name in ipairs(PAGES) do
    local w = width(name) + 4
    local label = i == active and S({ bold = true, fg = INK })(" " .. name .. " ")
      or S({ fg = GREY })(" " .. name .. " ")
    f:print(x, 1, line("╭" .. rep("─", w - 2) .. "╮"))
    f:print(x, 2, line("│"), label, line("│"))
    f:print(x, 3, line(i == active and ("┘" .. rep(" ", w - 2) .. "└") or ("┴" .. rep("─", w - 2) .. "┴")))
    x = x + w + 1
  end
end

-- Pages: each draws into f at animation frame t ---------------------------

local page = {}

page[1] = function(self, r, t)
  local f = r.f
  -- A staircase of gradient labels.
  local stair = 5
  for i = 1, stair do
    local bg = mix(PINK, VIOLET, (i - 1) / (stair - 1))
    f:print(1 + (i - 1) * 2, i, S({ bg = bg, fg = INK, italic = true, bold = true })(" Rex Blocks "))
  end
  local tx = 26
  f:print(tx, 2, S({ bold = true })("Custom blocks for a terminal multiplexer"))
  f:print(tx, 3, S({ fg = "#383838" })(rep("─", 42)))
  local x = f:print(tx, 4, "From Superlogical ")
  x = f:print(x, 4, S({ fg = GREY })("• "))
  f:print(x, 4, S({ fg = GREEN, link = "https://www.superlogical.com/rex/docs" })("superlogical.com/rex/docs"))

  -- A dialog over a wallpaper of wide characters.
  local top = 7
  local rows = math.max(7, f.height - top - 1)
  local wall = S({ fg = "#383838" })
  for y = top, top + rows - 1 do
    f:print(1, y, wall(rep("猫咪", floor(f.width / 4) + 1)))
  end
  local w, h = math.min(54, f.width - 4), 7
  local bx, by = floor((f.width - w) / 2) + 1, top + floor((rows - h) / 2)
  for y = by, by + h - 1 do f:print(bx, y, rep(" ", w)) end
  box(f, bx, by, w, h, S({ fg = PURPLE }))
  local q = "Are you sure you want to eat marmalade?"
  local qx = bx + floor((w - width(q)) / 2)
  -- The question's colors drift along the gradient as t advances.
  gradient_text(f, qx, by + 2, q, function(i, n)
    return mix("#FF7698", "#EDFF82", (sin((i / n) * math.pi + t * 0.15) + 1) / 2)
  end)
  local yes = self.state.button ~= 2
  local on = S({ bg = PINK, fg = INK, underline = true })
  local off = S({ bg = GREY, fg = INK })
  -- Clickable with the mouse; ←/→ and enter work too.
  local function answer(block, n)
    block.state.button = n
    block.cache.toast = n == 2 and "Maybe later, then." or "Marmalade it is! 🍊"
  end
  local b = bx + floor(w / 2) - 10
  ui.button(self, r, b, by + 4, "  Yes  ", function(block) answer(block, 1) end,
    { style = yes and on or off, pressed_style = S({ bg = "#C2185B", fg = INK }) })
  ui.button(self, r, b + 10, by + 4, "  Maybe  ", function(block) answer(block, 2) end,
    { style = yes and off or on, pressed_style = S({ bg = "#5f6157", fg = INK }) })
  if self.cache.toast then
    f:print(center_x(f, self.cache.toast), by + h, S({ fg = GREEN, bold = true })(self.cache.toast))
  end
end

page[2] = function(_, r, t)
  local f = r.f
  -- The 16 named colors.
  local names = { "black", "red", "green", "yellow", "blue", "magenta", "cyan", "white" }
  f:print(1, 1, S({ bold = true })("Named"))
  for i, n in ipairs(names) do
    f:print(1 + (i - 1) * 9, 2, S({ bg = n, fg = i == 1 and "white" or "black" })(rex.text.pad(" " .. n, 9)))
    f:print(1 + (i - 1) * 9, 3, S({ bg = "bright_" .. n, fg = "black" })(rex.text.pad(" bright", 9)))
  end

  -- The 256-color palette: the 6×6×6 cube in rows of 36, then the greys.
  f:print(1, 5, S({ bold = true })("256 colors"))
  for c = 0, 15 do f:print(1 + c * 2, 6, S({ bg = c })("  ")) end
  for c = 16, 231 do
    local i = c - 16
    f:print(1 + (i % 36) * 2, 7 + floor(i / 36), S({ bg = c })("  "))
  end
  for c = 232, 255 do f:print(1 + (c - 232) * 3, 13, S({ bg = c })("   ")) end

  -- Truecolor in half-block pixels: hue across, lightness down, drifting with t.
  local gx = 76
  local gw = math.max(0, f.width - gx)
  if gw >= 8 then
    f:print(gx, 1, S({ bold = true })("Truecolor ▀ pixels"))
    local rows = math.min(12, f.height - 2)
    for y = 1, rows do
      for x = 1, gw do
        local hue = x / gw * 300 + t * 4
        pixel_pair(f, gx + x - 1, y + 1, hsl(hue, 0.9, 0.75 - (2 * y - 1) / (rows * 2) * 0.55),
          hsl(hue, 0.9, 0.75 - (2 * y) / (rows * 2) * 0.55))
      end
    end
  end

  -- A gradient bar that sweeps across the width.
  local y = 15
  if y <= f.height then
    f:print(1, y, S({ bold = true })("Hex gradients"))
    for x = 1, f.width do
      f:print(x, y + 1, S({ bg = hsl(x * 3 + t * 6, 0.8, 0.6) })(" "))
      f:print(x, y + 2, S({ bg = mix(PINK, "#00F5D4", x / f.width) })(" "))
    end
  end
end

page[3] = function(_, r)
  local f = r.f
  local attrs = {
    { "bold", { bold = true } }, { "dim", { dim = true } }, { "italic", { italic = true } },
    { "underline", { underline = true } }, { "strikethrough", { strikethrough = true } },
    { "reverse", { reverse = true } },
    { "link", { link = "https://github.com/charmbracelet/lipgloss", fg = GREEN, underline = true } },
    { "all at once", { bold = true, italic = true, underline = true, fg = PINK, bg = "#2a2a2a" } },
  }
  f:print(1, 1, S({ bold = true })("Attributes"))
  for i, a in ipairs(attrs) do
    f:print(1, 1 + i, S({ fg = GREY })(rex.text.pad(a[1], 14)), S(a[2])("The quick brown fox"))
  end
  local x = f:print(40, 2, S({ bold = true })("Spans "))
  x = f:print(x, 2, S({ fg = PINK })("mix "))
  x = f:print(x, 2, S({ fg = "#00F5D4", italic = true })("in "))
  f:print(x, 2, S({ bg = PURPLE, fg = INK })(" one line "))
  f:print(40, 3, S({ fg = GREY })("Wide: "), "猫咪 ⛩  🍥 🦖 é")
  f:print(40, 4, S({ fg = GREY })("rex.text.width(\"猫咪🍥\") = "), tostring(width("猫咪🍥")))
  f:print(40, 5, S({ fg = GREY })("truncate: "), rex.text.truncate("A long line that will not fit", 18))
  f:print(40, 6, S({ fg = GREY })("truncate_left: "), rex.text.truncate_left("…/a/long/path/to/init.lua", 16))

  -- rex.text.wrap in three boxes, aligned right, centered, and left.
  local text = {
    "The Romans learned from the Greeks that quinces slowly cooked with honey would set when cool.",
    "Medieval quince preserves, which went by the French name cotignac, came in clear and pulp versions.",
    "In 1524, Henry VIII received a box of marmalade from Mr. Hull of Exeter. It was probably marmelada.",
  }
  local top = 12
  local h = math.min(7, f.height - top + 1)
  if h < 4 then return end
  local gap = 2
  local w = floor((f.width - gap * 2) / 3)
  local bg = S({ bg = VIOLET, fg = INK })
  for i, body in ipairs(text) do
    local x0 = 1 + (i - 1) * (w + gap)
    for y = top, top + h - 1 do f:print(x0, y, bg(rep(" ", w))) end
    for n, line in ipairs(rex.text.wrap(body, w - 4)) do
      if n > h - 2 then break end
      local pad = w - 4 - width(line)
      local lead = i == 1 and pad or (i == 2 and floor(pad / 2) or 0)
      f:print(x0 + 2 + lead, top + n, bg(line))
    end
  end
end

local CITRUS = { { "Grapefruit", true }, { "Yuzu", true }, { "Citron" }, { "Kumquat" }, { "Pomelo" } }
local LOG = {}
for i = 1, 200 do
  LOG[i] = string.format("%s  %-5s  request %d served in %dms", os.date("%H:%M:%S", 1700000000 + i * 7),
    ({ "INFO", "WARN", "DEBUG" })[i % 3 + 1], i, (i * 37) % 900)
end

page[4] = function(self, r, t)
  local f = r.f
  local left, rest = f:cut_left(24)
  left:print(1, 1, S({ bold = true })("Citrus Fruits to Try"))
  left:print(1, 2, S({ fg = "#383838" })(rep("─", 20)))
  for i, c in ipairs(CITRUS) do
    if c[2] then
      left:print(1, 2 + i, S({ fg = GREEN })("✓ "), S({ strikethrough = true, dim = true })(c[1]))
    else
      left:print(3, 2 + i, c[1])
    end
  end

  local mid, right = rest:cut_left(floor(rest.width * 0.55))
  mid:print(1, 1, S({ bold = true })("frame:list"), S({ fg = GREY })("  j/k to move, last keeps scroll"))
  local _, listf = mid:cut_top(2)
  local rows = {}
  for i = 1, 40 do
    rows[i] = { S({ fg = GREY })(tostring(i)), "Item number " .. i, S({ fg = hsl(i * 9, 0.8, 0.65) })("●") }
  end
  self.cache.list = listf:list({
    items = rows,
    columns = { { width = 3, align = "right" }, "auto", 1 },
    selected = self.state.sel or 1,
    selected_style = S({ bg = PURPLE, fg = INK, bold = true }),
    last = self.cache.list,
  })

  right:print(2, 1, S({ bold = true })("text_view"), S({ fg = GREY })("  line_numbers, auto-scroll"))
  local _, viewf = right:cut_top(2)
  local _, viewf2 = viewf:cut_left(1)
  if not self.cache.view then
    self.cache.view = rex.tui.text_view({ text = table.concat(LOG, "\n"), line_numbers = true, wrap = false })
  end
  if t % 8 == 0 then self.cache.view:scroll(1) end
  viewf2:text_view(self.cache.view)
end

local SPINNERS = {
  { "dots", { "⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏" } },
  { "line", { "-", "\\", "|", "/" } },
  { "pulse", { "█", "▓", "▒", "░", "▒", "▓" } },
  { "grow", { "▁", "▂", "▃", "▄", "▅", "▆", "▇", "█", "▇", "▆", "▅", "▄", "▃", "▂" } },
  { "arrows", { "←", "↖", "↑", "↗", "→", "↘", "↓", "↙" } },
  { "bounce", { "⠁", "⠂", "⠄", "⡀", "⢀", "⠠", "⠐", "⠈" } },
  { "meter", { "▱▱▱", "▰▱▱", "▰▰▱", "▰▰▰", "▰▰▱", "▰▱▱" } },
  { "points", { "∙∙∙", "●∙∙", "∙●∙", "∙∙●" } },
  { "moon", { "🌑", "🌒", "🌓", "🌔", "🌕", "🌖", "🌗", "🌘" } },
  { "globe", { "🌍", "🌎", "🌏" } },
  { "clock", { "🕐", "🕑", "🕒", "🕓", "🕔", "🕕", "🕖", "🕗", "🕘", "🕙", "🕚", "🕛" } },
  { "hearts", { "💛", "💙", "💜", "💚", "❤️" } },
}

local function spinner(frames, t) return frames[t % #frames + 1] end

local EIGHTHS = { "▏", "▎", "▍", "▌", "▋", "▊", "▉", "█" }

-- A progress bar of fraction p, w cells wide, colored from a to b.
local function bar(f, x, y, w, p, a, b)
  local cells = p * w
  for i = 1, w do
    local fill = cells - (i - 1)
    local ch = fill >= 1 and "█" or (fill > 0 and EIGHTHS[math.max(1, floor(fill * 8))] or " ")
    f:print(x + i - 1, y, S({ fg = mix(a, b, i / w), bg = "#262626" })(ch))
  end
end

page[5] = function(self, r, t)
  local f = r.f
  f:print(1, 1, S({ bold = true })("Spinners"))
  for i, sp in ipairs(SPINNERS) do
    local col, row = (i - 1) % 3, floor((i - 1) / 3)
    local x = 1 + col * 15
    f:print(x, 2 + row, S({ fg = hsl(i * 30 + t * 3, 0.85, 0.7) })(spinner(sp[2], t)), S({ fg = GREY })(" " .. sp[1]))
  end

  f:print(1, 6, S({ bold = true })("Progress"))
  local bars = { { 0.013, PINK, PURPLE }, { 0.021, "#00F5D4", "#3A86FF" }, { 0.008, "#FFBE0B", "#FB5607" } }
  for i, b in ipairs(bars) do
    local p = (t * b[1]) % 1.15
    p = math.min(p, 1)
    bar(f, 1, 6 + i, 40, p, b[2], b[3])
    f:print(43, 6 + i, S({ fg = GREY })(string.format("%3d%%", floor(p * 100))))
  end

  -- A ball that bounces between the walls.
  local lane = 40
  local pos = floor(math.abs(((t * 0.7) % (2 * (lane - 1))) - (lane - 1))) + 1
  f:print(1, 11, S({ fg = "#383838" })("[" .. rep(" ", lane) .. "]"))
  f:print(1 + pos, 11, S({ fg = PINK })("●"))

  -- A marquee that scrolls through a loop of text.
  local msg = "  ★ Rex blocks are just Lua ★ draw anything ★ animate everything ★"
  local off = t % #msg
  local shown = (msg .. msg):sub(off + 1, off + lane)
  gradient_text(f, 2, 12, shown, function(i, n) return hsl(i / n * 120 + t * 5, 0.9, 0.7) end, { bold = true })

  -- A random-walk sparkline that grows one sample per frame.
  local blocks = { "▁", "▂", "▃", "▄", "▅", "▆", "▇", "█" }
  self.cache.walk = self.cache.walk or {}
  local walk = self.cache.walk
  if self.cache.walk_t ~= t then
    self.cache.walk_t = t
    local last = walk[#walk] or 4
    table.insert(walk, math.max(1, math.min(8, last + math.random(-1, 1))))
    while #walk > lane do table.remove(walk, 1) end
  end
  f:print(1, 14, S({ bold = true })("Sparkline"))
  for i, v in ipairs(walk) do f:print(1 + i, 15, S({ fg = mix("#3A86FF", PINK, v / 8) })(blocks[v])) end

  -- Plasma in half-block pixels.
  local px, pw = 48, f.width - 48
  local rows = math.min(f.height - 2, 14)
  if pw >= 10 then
    f:print(px, 1, S({ bold = true })("Plasma"))
    local time = t * 0.12
    for y = 1, rows do
      for x = 1, pw do
        local function v(yy)
          local a = sin(x / 5 + time) + sin(yy / 3 + time * 1.3) + sin((x + yy) / 7 + time * 0.7)
            + sin(math.sqrt(x * x + yy * yy) / 4 - time)
          return hsl(a * 45 + t * 2, 0.85, 0.55)
        end
        pixel_pair(f, px + x - 1, y + 1, v(y * 2 - 1), v(y * 2))
      end
    end
  end
end

local QUINCE = {
  "The Romans learned from the Greeks that quinces slowly cooked with honey would set when cool. Apicius gives a recipe for preserving whole quinces in a bath of honey diluted with defrutum.",
  "Medieval quince preserves, which went by the French name cotignac, came in a clear version and a fruit pulp version, and began to lose their medieval spices in the 16th century.",
  "In 1524, Henry VIII received a box of marmalade from Mr. Hull of Exeter. It was probably marmelada, a solid quince paste from Portugal.",
  "Marmalade comes from the Portuguese marmelada, from marmelo, quince.",
}

-- A filled panel with a title, and selectable text inside it (lib/ui.lua).
local function panel(self, r, color, label, text)
  r.f:fill(S({ bg = color }))
  r.f:print(2, 1, S({ bg = color, fg = INK, bold = true })(label .. "  " .. r.width .. "×" .. r.height))
  local _, body = r:cut("top", 2)
  ui.text(self, body:inset(1, 0), label, text, {
    style = S({ bg = color, fg = INK }),
    selected_style = S({ bg = INK, fg = color, bold = true }),
    on_copy = function(block, copied)
      block.cache.toast = "Copied " .. #copied .. " characters from " .. label
    end,
  })
end

page[6] = function(self, page_r)
  -- The bottom row reports the selection and the last mouse event.
  local r, info = page_r:cut("bottom", 1)
  local x = info.f:print(1, 1, S({ fg = GREEN, bold = true })(self.cache.toast or "Drag, or click then shift-click, inside one panel to select."))
  ui.button(self, info, x + 2, 1, " clear ", function(block)
    block.cache.ui_selection, block.cache.toast = nil, nil
  end, { style = S({ bg = "#353533", fg = INK }), pressed_style = S({ bg = PINK, fg = INK }) })
  info.f:print_right(1, S({ fg = GREY })("mouse: " .. (self.cache.mouse or "-")))

  local left, rest = r:cut("left", floor(r.width * 0.3))
  panel(self, left, "#6124DF", "cut_left(30%)", QUINCE[1])
  local _, rest2 = rest:cut("left", 1)
  local top, below = rest2:cut("top", floor(rest2.height * 0.4))
  panel(self, top, PINK, "cut_top(40%)", QUINCE[2])
  local _, below2 = below:cut("top", 1)
  local mid, bottom = below2:cut("bottom", 4)
  local ml, mr = mid:cut("right", floor(mid.width * 0.45))
  panel(self, ml, "#3A86FF", "rest", QUINCE[3])
  panel(self, mr, "#00A896", "cut_right(45%)", QUINCE[4])
  panel(self, bottom, "#FB5607", "cut_bottom(4)", "Drag, or click then shift-click, inside one panel to copy just its text.")
end

-- The status bar --------------------------------------------------------

local function status(self, f, t)
  local bg = "#353533"
  f:fill(S({ bg = bg }))
  local x = f:print(1, 1, S({ bg = PINK, fg = INK, bold = true })(" STATUS "))
  x = f:print(x, 1, S({ bg = bg, fg = "#C1C6B2" })(" " .. PAGES[self.state.page or 1] .. " "))
  f:print(x, 1, S({ bg = bg, fg = GREY })(self.state.paused and "⏸ paused" or (spinner(SPINNERS[1][2], t) .. " " .. self.cache.fps .. " fps")))
  local right = { { " UTF-8 ", "#A550DF" }, { " 🍥 Fish Cake ", "#6124DF" }, { " " .. os.date("%H:%M:%S") .. " ", PURPLE } }
  local total = 0
  for _, r in ipairs(right) do total = total + width(r[1]) end
  local rx = f.width - total + 1
  for _, r in ipairs(right) do rx = f:print(rx, 1, S({ bg = r[2], fg = INK })(r[1])) end
end

-- The block -------------------------------------------------------------

local function go(self, n)
  self.state.page = (n - 1) % #PAGES + 1
  self.cache.toast = nil
  self:redraw()
end

local keys = {
  tab = function(self) go(self, (self.state.page or 1) + 1) end,
  ["shift+tab"] = function(self) go(self, (self.state.page or 1) - 1) end,
  l = function(self) go(self, (self.state.page or 1) + 1) end,
  h = function(self) go(self, (self.state.page or 1) - 1) end,
  left = function(self) self.state.button = 1; self:redraw() end,
  right = function(self) self.state.button = 2; self:redraw() end,
  enter = function(self)
    if (self.state.page or 1) == 1 then
      self.cache.toast = self.state.button == 2 and "Maybe later, then." or "Marmalade it is! 🍊"
      self:redraw()
    end
  end,
  space = function(self) self.state.paused = not self.state.paused; self:redraw() end,
  j = function(self)
    if self.cache.list then self.state.sel = self.cache.list:move(self.state.sel or 1, 1) end
    self:redraw()
  end,
  k = function(self)
    if self.cache.list then self.state.sel = self.cache.list:move(self.state.sel or 1, -1) end
    self:redraw()
  end,
}
for i = 1, #PAGES do keys[tostring(i)] = function(self) go(self, i) end end

rex.block_type({
  name = "com.tom.play.ground",
  title = "TUI Playground",
  description = "Everything the block TUI library can draw, animated",
  draw = function(self, frame)
    if not self.cache.timer then
      self.cache.t, self.cache.fps, self.cache.frames, self.cache.second = 0, 0, 0, os.time()
      self.cache.timer = self:every(TICK, function()
        if not self.state.paused then self.cache.t = self.cache.t + 1 end
        self:redraw()
      end)
    end
    -- Count draws per wall-clock second for the status bar.
    self.cache.frames = self.cache.frames + 1
    if os.time() ~= self.cache.second then
      self.cache.fps, self.cache.frames, self.cache.second = self.cache.frames, 0, os.time()
    end

    local t = self.cache.t
    local head, rest = ui.root(self, frame):cut("top", 4)
    local body, foot = rest:cut("bottom", 2)
    local _, body2 = body:cut("left", 1)
    local hintf, statusf = foot.f:cut_top(1)
    tabs(head.f, self.state.page or 1)
    page[self.state.page or 1](self, body2, t)
    hintf:hints({
      { key = "1-6/tab", label = "page" },
      { key = "←/→ enter", label = "dialog" },
      { key = "j/k", label = "list" },
      { key = "space", label = "pause" },
    })
    status(self, statusf, t)
  end,
  keys = keys,
  on = {
    mouse = function(self, ev)
      -- Shown on the Layout page, to see what a real mouse sends.
      self.cache.mouse = string.format("%s %s %d,%d %s", ev.kind, ev.button or "-", ev.x, ev.y, ev.mods or "")
      ui.mouse(self, ev)
    end,
  },
  methods = {
    -- rex block call selection -b <block>
    selection = {
      description = "The text currently selected",
      run = function(self) return { text = ui.selection(self) } end,
    },
    -- rex block call click '{"x": 10, "y": 8}' -b <block>: a press and a release
    click = {
      description = "Act as a left click at a cell (shift for shift-click), for testing",
      args = { x = "integer", y = "integer", shift = "boolean?" },
      run = function(self, args)
        local mods = args.shift and "shift" or ""
        ui.mouse(self, { kind = "press", button = "left", x = args.x, y = args.y, mods = mods })
        ui.mouse(self, { kind = "release", button = "left", x = args.x, y = args.y, mods = mods })
        return { toast = self.cache.toast }
      end,
    },
  },
})
