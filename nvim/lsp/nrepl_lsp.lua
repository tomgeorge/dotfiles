return {
  cmd = function(dispatchers)
    return require("nrepl-lsp.server").create()(dispatchers)
  end,
  filetypes = { "clojure" },
  workspace_required = false,
}
