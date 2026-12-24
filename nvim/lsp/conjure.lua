---@type vim.lsp.Config
return {
  cmd = { "nvim", "--headless", "-l", "/Users/tgeorge/git/conjure/lua/conjure/lsp/server.lua" },
  root_markers = { ".nrepl-port", "deps.edn", "project.clj" },
  filetypes = { "clojure" },
}
