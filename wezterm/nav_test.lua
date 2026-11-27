-- Run: nvim --headless -u NONE -l wezterm/nav_test.lua
-- WezTerm's GUI can't be driven headlessly, so this stubs the wezterm module
-- and checks which action each key resolves to.
local dir = debug.getinfo(1, "S").source:match("^@(.*)/[^/]*$") or "."

-- Actions become { name, arg } so tests can compare them.
package.loaded.wezterm = {
	action = setmetatable({}, {
		__index = function(_, name)
			return function(arg)
				return { name, arg }
			end
		end,
	}),
	action_callback = function(fn)
		return { "callback", fn }
	end,
	handlers = {},
	on = function(event, fn)
		package.loaded.wezterm.handlers[event] = fn
	end,
}
-- By path, not require: nvim searches its runtimepath first, where
-- ~/.config/nvim/lua/nav.lua (nvim's own nav module) would win.
local nav = dofile(dir .. "/nav.lua")

local failures = 0
local function eq(got, want, what)
	if vim.deep_equal(got, want) then
		return
	end
	failures = failures + 1
	print(("FAIL %s:\n  got  %s\n  want %s"):format(what, vim.inspect(got), vim.inspect(want)))
end

local function pane(process, user_vars)
	return {
		get_foreground_process_name = function()
			return process
		end,
		get_user_vars = function()
			return user_vars or {}
		end,
	}
end

-- vim_in_front
for process, want in pairs({
	["/nix/store/abc-neovim/bin/nvim"] = true,
	["/usr/bin/vim.basic"] = true,
	["C:\\bin\\NVIM.EXE"] = true,
	["/usr/bin/vimtutor"] = false,
	["/bin/fish"] = false,
	[""] = false,
}) do
	eq(nav.vim_in_front(pane(process)), want, "vim_in_front(" .. process .. ")")
end
eq(nav.vim_in_front(pane(nil)), false, "vim_in_front(nil)") -- mux panes may not report one

-- nvim over ssh announces itself; the var is only trusted while ssh is in
-- front, so one left behind by a dropped connection doesn't trap the keys.
eq(nav.vim_in_front(pane("/usr/bin/ssh", { tg_nav_vim = "1" })), true, "vim_in_front(ssh, nvim announced)")
eq(nav.vim_in_front(pane("/usr/bin/ssh", { tg_nav_vim = "" })), false, "vim_in_front(ssh, nvim gone)")
eq(nav.vim_in_front(pane("/usr/bin/ssh")), false, "vim_in_front(ssh)")
eq(nav.vim_in_front(pane("/bin/fish", { tg_nav_vim = "1" })), false, "vim_in_front(fish, stale var)")
eq(
	nav.nav_action(pane("/usr/bin/ssh", { tg_nav_vim = "1" }), "h", "Left"),
	{ "SendKey", { key = "h", mods = "CTRL" } },
	"ctrl+h to remote nvim"
)

-- ctrl+hjkl
local send_h = { "SendKey", { key = "h", mods = "CTRL" } }
eq(nav.nav_action(pane("/bin/nvim"), "h", "Left"), send_h, "ctrl+h to nvim")
eq(nav.nav_action(pane("/bin/fish"), "h", "Left"), { "ActivatePaneDirection", "Left" }, "ctrl+h in fish")

-- apply_to_config binds ctrl+a to the leader table, cmd+]/[ to WezTerm's
-- tabs, and ctrl+hjkl to callbacks that perform the chosen action on the pane.
local config = { keys = { { key = "q" } } }
local leader_keys = { { key = "c" } }
nav.apply_to_config(config, leader_keys)
eq(config.key_tables.leader, leader_keys, "leader key table")
local bound = {}
for _, k in ipairs(config.keys) do
	bound[#bound + 1] = k.key .. (k.mods and ("/" .. k.mods) or "")
end
eq(bound, { "q", "a/CTRL", "h/CTRL", "j/CTRL", "k/CTRL", "l/CTRL", "]/SUPER", "[/SUPER" }, "bound keys")

eq(
	config.keys[2].action,
	{ "ActivateKeyTable", { name = "leader", one_shot = true, timeout_milliseconds = 1000 } },
	"ctrl+a action"
)
eq(config.keys[7].action, { "ActivateTabRelative", 1 }, "cmd+] action")
eq(config.keys[8].action, { "ActivateTabRelative", -1 }, "cmd+[ action")

local performed
local window = {
	perform_action = function(_, action, p)
		performed = { action, p }
	end,
}
local fish = pane("/bin/fish")
config.keys[4].action[2](window, fish) -- ctrl+j
eq(performed, { { "ActivatePaneDirection", "Down" }, fish }, "ctrl+j callback")

-- nvim's edge user var moves WezTerm focus.
local on_var = package.loaded.wezterm.handlers["user-var-changed"]
eq(on_var, nav.on_user_var, "user-var-changed handler registered")
local remote = pane("/usr/bin/ssh", { tg_nav_vim = "1" })
for value, want in pairs({
	["left:1"] = { { "ActivatePaneDirection", "Left" }, remote },
	["down:12"] = { { "ActivatePaneDirection", "Down" }, remote },
	["sideways:1"] = false,
	["left"] = false,
}) do
	performed = false
	on_var(window, remote, "tg_nav_edge", value)
	eq(performed, want, "tg_nav_edge=" .. value)
end
performed = false
on_var(window, remote, "other", "left:1")
eq(performed, false, "other user vars ignored")

if failures > 0 then
	print(failures .. " failure(s)")
	os.exit(1)
end
print("ok")
