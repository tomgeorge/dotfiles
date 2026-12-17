-- Rex config, written to ~/.config/rex/init.lua by nix on every machine
-- (nix/modules/features/rex.nix). After a rebuild, run `rex config reload`.

-- Resume nvim after a server restart. nvim-osc7577 (nvim/lua/plugins) reports
-- `nvim -S <session file>`; Rex only runs commands a rule trusts.
local state = os.getenv("XDG_STATE_HOME") or (os.getenv("HOME") .. "/.local/state")
rex.set("resume.trust", {
  nvim = {
    command = { "nvim", "-S", rex.match.under(state .. "/nvim/osc7577") },
    flags = { ["-S"] = { "drop", values = 1 } },
  },
})

-- Minimize the focused floating window (formerly unblok_hide, whose only working
-- part was this fallback).
rex.bind("alt+cmd+j", "pane.minimize_floating")

rex.bind("cmd+b", "client.sidebar.toggle")
