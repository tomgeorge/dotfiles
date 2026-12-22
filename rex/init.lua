-- Rex config, linked or written to ~/.config/rex/init.lua by nix on every machine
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

-- Custom blocks (rex/BLOCKS.md), one module each in rex/blocks/. rex.plugin
-- arrived in Rex 1.1, and the Linux hosts' locked Rex may be older.
if rex.plugin then
  rex.plugin({ name = "demo", module = "blocks.counter" })
  rex.plugin({ name = "todoist", module = "blocks.todoist" })
  rex.plugin({ name = "prs", module = "blocks.prs" })
  rex.plugin({ name = "playground", module = "blocks.playground" })

  -- Open a block of flavor to the right of the focused block.
  local function split_beside(ctx, flavor, options)
    local _, err = rex.session.new_split({
      session_id = ctx.session_id,
      direction = "horizontal",
      side = "after",
      ratio = 0.65,
      focus = true,
      layout = rex.layout.block({ flavor = flavor, options = options }),
    })
    if err then error(err) end
  end

  -- Ask which repository to show, from the ones I have open PRs in. Returns
  -- the options for rex/blocks/prs.lua's block, or nil if cancelled. The Rex
  -- app's server runs with PATH=/usr/bin:/bin, which has no gh; prs.lua sets
  -- the same PATH.
  local gh_env = {
    PATH = "/etc/profiles/per-user/" .. os.getenv("USER") .. "/bin:"
      .. os.getenv("HOME") .. "/.nix-profile/bin:/run/current-system/sw/bin:/opt/homebrew/bin:/usr/bin:/bin",
  }
  local function pick_pr_repo()
    local r, err = rex.exec({ "gh", "search", "prs", "--author", "@me", "--state", "open",
      "--limit", "200", "--json", "repository" }, { env = gh_env, timeout = 30 })
    if not r then error(err) end
    if r.code ~= 0 then error("gh search prs: " .. r.stderr) end

    local prs = rex.json.decode(r.stdout)
    local counts, repos = {}, {}
    for _, pr in ipairs(prs) do
      local name = pr.repository.nameWithOwner
      if not counts[name] then table.insert(repos, name) end
      counts[name] = (counts[name] or 0) + 1
    end
    table.sort(repos, function(a, b) return counts[a] > counts[b] end)

    local items = { { id = "*", title = "All repositories", detail = tostring(#prs) } }
    for _, name in ipairs(repos) do
      table.insert(items, { id = name, title = name, detail = tostring(counts[name]) })
    end
    local repo = rex.ui.pick({ title = "Open PRs in", items = items })
    return repo and { repo = repo }
  end

  -- Blocks that need a question answered before they open; the answer becomes
  -- the block's options.
  local ask_options = { ["com.tom.gh.prs"] = pick_pr_repo }

  -- One key for every custom block: pick from the block types that plugins
  -- offer, so a new block in rex/blocks/ shows up here without another binding.
  rex.action({
    name = "open_block",
    title = "Open Custom Block",
    run = function(ctx)
      local list, err = rex.call("block_creator.list")
      if not list then error(err) end
      local items = {}
      for _, creator in ipairs(list.creators) do
        if creator.plugin then
          for _, flavor in ipairs(creator.flavors) do
            local id = creator.name .. "." .. flavor.name
            table.insert(items, { id = id, title = flavor.title, subtitle = id })
          end
        end
      end
      table.sort(items, function(a, b) return a.title < b.title end)

      local flavor = rex.ui.pick({ title = "Open block", items = items })
      if not flavor then return end
      local options
      if ask_options[flavor] then
        options = ask_options[flavor]()
        if not options then return end
      end
      split_beside(ctx, flavor, options)
    end,
  })
  rex.bind("alt+cmd+o", "open_block")
end
