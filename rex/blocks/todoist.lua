-- A dummy Todoist "Today" block: fake tasks kept in self.state, no API calls.
-- Open one with alt+cmd+t, or `rex block new com.tom.todoist.today`.
-- See ../BLOCKS.md for how the block API works.

local SEED = {
  { content = "Review the block API guide", priority = 1 },
  { content = "Reply to the Linear triage thread", priority = 2 },
  { content = "Book dentist", priority = 3 },
  { content = "Water the plants", priority = 4 },
}

-- Todoist's priority colors: p1 red, p2 orange, p3 blue, p4 none.
local PRIORITY = {
  rex.tui.style({ fg = "red", bold = true }),
  rex.tui.style({ fg = 208 }),
  rex.tui.style({ fg = "blue" }),
  rex.tui.style({ dim = true }),
}
local BOLD = rex.tui.style({ bold = true })
local DIM = rex.tui.style({ dim = true })
local SELECTED = rex.tui.style({ reverse = true })

-- self.state starts empty for a new block and persists after that.
local function tasks(self)
  if not self.state.tasks then
    self.state.tasks = {}
    for i, t in ipairs(SEED) do
      self.state.tasks[i] = { content = t.content, priority = t.priority, done = false }
    end
    self.state.sel = 1
  end
  return self.state.tasks
end

local function clamp_sel(self)
  local n = #tasks(self)
  self.state.sel = math.max(1, math.min(self.state.sel or 1, math.max(n, 1)))
end

local function move(self, by)
  self.state.sel = (self.state.sel or 1) + by
  clamp_sel(self)
  self:redraw()
end

local function add(self, content, priority)
  table.insert(tasks(self), { content = content, priority = priority or 4, done = false })
  self.state.sel = #self.state.tasks
  self:redraw()
end

local function selected(self)
  return tasks(self)[self.state.sel or 1]
end

rex.block_type({
  name = "com.tom.todoist.today",
  title = "Todoist",
  draw = function(self, frame)
    local list = tasks(self)
    local open = 0
    for _, t in ipairs(list) do
      if not t.done then open = open + 1 end
    end

    local head, rest = frame:cut_top(2)
    local body, foot = rest:cut_bottom(1)
    head:print(1, 1, BOLD("Today"), DIM("  " .. (os.date("%a %d %b"):gsub("^%l", string.upper))))
    head:print_right(1, DIM(open .. " open"))

    if #list == 0 then
      body:print(1, 1, DIM("Nothing left. Press a to add a task."))
    else
      local rows = {}
      for i, t in ipairs(list) do
        local text = t.done and DIM(t.content) or t.content
        rows[i] = { t.done and "✓" or "○", text, PRIORITY[t.priority]("p" .. t.priority) }
      end
      body:list({
        items = rows,
        columns = { 1, "auto", 2 },
        selected = self.state.sel,
        selected_style = SELECTED,
      })
    end

    foot:hints({
      { key = "j/k", label = "move" },
      { key = "x", label = "done" },
      { key = "a", label = "add" },
      { key = "1-4", label = "priority" },
      { key = "d", label = "delete" },
    })
  end,
  keys = {
    j = function(self) move(self, 1) end,
    k = function(self) move(self, -1) end,
    down = function(self) move(self, 1) end,
    up = function(self) move(self, -1) end,
    x = function(self)
      local t = selected(self)
      if t then t.done = not t.done; self:redraw() end
    end,
    d = function(self)
      if selected(self) then
        table.remove(self.state.tasks, self.state.sel)
        clamp_sel(self)
        self:redraw()
      end
    end,
    -- self:input waits for the answer: the text, or nil if cancelled.
    a = function(self)
      local content = self:input({ title = "Add task" })
      if content and content ~= "" then add(self, content) end
    end,
    ["1"] = function(self) local t = selected(self); if t then t.priority = 1; self:redraw() end end,
    ["2"] = function(self) local t = selected(self); if t then t.priority = 2; self:redraw() end end,
    ["3"] = function(self) local t = selected(self); if t then t.priority = 3; self:redraw() end end,
    ["4"] = function(self) local t = selected(self); if t then t.priority = 4; self:redraw() end end,
  },
  methods = {
    -- rex block call add '{"content": "Buy milk", "priority": 1}' -b <block>
    add = {
      description = "Add a task",
      args = { content = "string", priority = "integer?" },
      run = function(self, args)
        add(self, args.content, args.priority)
        return { count = #self.state.tasks }
      end,
    },
    -- rex block call tasks -b <block>
    tasks = {
      description = "List the tasks",
      run = function(self) return { tasks = tasks(self) } end,
    },
  },
})
