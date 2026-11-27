-- ctrl+hjkl moves between nvim windows; at nvim's edge it hands off to
-- WezTerm (see NAV_PLAN.md).
--
-- The handoff works locally or over ssh through WezTerm user vars: tg_nav_vim
-- says nvim is in front (so WezTerm passes ctrl+hjkl through ssh), and
-- tg_nav_edge asks WezTerm to move.
local M = {}

local directions = { h = "left", j = "down", k = "up", l = "right" }

-- Overridable so tests can capture what reaches the terminal.
M.send = function(seq)
  if vim.api.nvim_ui_send then
    vim.api.nvim_ui_send(seq)
  else
    -- Before 0.12 (an older nvim on an ssh host): stderr is the terminal.
    vim.fn.chansend(vim.v.stderr, seq)
  end
end

local function set_user_var(name, value)
  M.send(("\027]1337;SetUserVar=%s=%s\007"):format(name, vim.base64.encode(value)))
end

local edges = 0

-- Overridable so tests can record the handoff instead of running it.
M.handoff = function(direction)
  -- The counter makes every value new: WezTerm only fires on a change.
  edges = edges + 1
  set_user_var("tg_nav_edge", ("%s:%d"):format(direction, edges))
end

-- go moves one window in dir ("h", "j", "k" or "l"), handing off when nvim
-- has no window that way.
function M.go(dir)
  local win = vim.api.nvim_get_current_win()
  vim.cmd.wincmd(dir)
  if vim.api.nvim_get_current_win() == win then
    M.handoff(directions[dir])
  end
end

-- setup announces nvim to WezTerm while it's in front: from start to exit,
-- and not while suspended (ctrl+z hands the terminal back to the shell).
function M.setup()
  local group = vim.api.nvim_create_augroup("tg_nav", { clear = true })
  local function announce(value)
    return function()
      set_user_var("tg_nav_vim", value)
    end
  end
  vim.api.nvim_create_autocmd({ "UIEnter", "VimResume" }, { group = group, callback = announce("1") })
  vim.api.nvim_create_autocmd({ "VimLeavePre", "VimSuspend" }, { group = group, callback = announce("") })
end

return M
