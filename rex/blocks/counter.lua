-- A minimal custom Rex block (Rex Server 1.1+), loaded by rex.plugin in ../init.lua.
-- Open one with `rex block new com.tom.demo.counter`; edits reload on save.
--
-- The Lua block API is undocumented while 1.1 is in preview; this was worked out
-- against 1.1.0-preview.2. self.state persists across restarts, self.cache does
-- not, and frame coordinates are 1-based.

local function add(self, by)
  self.state.n = (self.state.n or 0) + by
  self:redraw()
end

rex.block_type({
  name = "com.tom.demo.counter",
  title = "Counter",
  draw = function(self, frame)
    frame:print(1, 1, "count: " .. (self.state.n or 0))
    frame:print(1, 3, "+/- change, 0 resets")
  end,
  keys = {
    ["+"] = function(self) add(self, 1) end,
    ["-"] = function(self) add(self, -1) end,
    ["0"] = function(self) add(self, -(self.state.n or 0)) end,
  },
  -- `rex block call <block> add '{"by": 5}'`
  methods = {
    add = {
      description = "Add to the count and return it",
      args = { by = "number" },
      run = function(self, args)
        add(self, args.by or 1)
        return { n = self.state.n }
      end,
    },
  },
})
