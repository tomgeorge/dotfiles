-- ctrl+hjkl across nvim splits and Rex panes. Off by default.
-- To turn on: set enabled = true, drop the ctrl+hjkl maps in lua/mappings.lua
-- (they'd override these), and add the Rex half to ~/.config/rex/init.lua:
-- https://github.com/fdarian/rex-navigator#rex
---@module 'lazy'
---@type LazySpec
return {
  "fdarian/rex-navigator",
  enabled = false,
  opts = {},
}
