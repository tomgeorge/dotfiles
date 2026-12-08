---@module 'lazy'
---@type LazySpec
return {
  "folke/lazydev.nvim",
  dependencies = {
    "DrKJeff16/wezterm-types",
    "jocades/rex-types",
  },
  ft = "lua",
  opts = {
    library = {
      { path = "wezterm-types", words = { "wezterm" } },
      { path = "rex-types/types", words = { "rex" } },
    },
  },
  config = true,
  keys = {
    {
      "<leader>lu",
      function()
        require("commands").unload_lua_ns()
      end,
      desc = "Unload lua namespaces",
    },
  },
}
