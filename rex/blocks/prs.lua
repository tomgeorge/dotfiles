-- A thin client for my open GitHub PRs, with their checks and reviews.
-- alt+cmd+p in init.lua picks a repository and opens this block for it; the
-- repository arrives in self.options.repo ("*" means all of them).
-- See ../BLOCKS.md for how the block API works.

-- The Rex app's server runs with PATH=/usr/bin:/bin, which has no gh.
local ENV = {
  PATH = "/etc/profiles/per-user/" .. os.getenv("USER") .. "/bin:"
    .. os.getenv("HOME") .. "/.nix-profile/bin:/run/current-system/sw/bin:/opt/homebrew/bin:/usr/bin:/bin",
}
local REFRESH_SECS = 120

local BOLD = rex.tui.style({ bold = true })
local DIM = rex.tui.style({ dim = true })
local RED = rex.tui.style({ fg = "red" })
local DRAFT = rex.tui.style({ fg = "yellow" })
local SELECTED = rex.tui.style({ reverse = true })
local GREEN = rex.tui.style({ fg = "green" })

-- One glyph per state, shared by the rows and the header's tallies.
local CHECK_MARK = { pass = GREEN("✓"), fail = RED("✗"), pending = DRAFT("●") }
local REVIEW_MARK = { approved = GREEN("✔"), changes = RED("±"), required = DIM("○") }
local CONFLICT_MARK = RED("⚠")

-- The header's second row: how many PRs need what, e.g. "✗ 2 failing  ✔ 1 approved".
local function summary(prs)
  local n = { fail = 0, pending = 0, changes = 0, approved = 0, required = 0, conflict = 0, draft = 0 }
  for _, pr in ipairs(prs) do
    if pr.checks then n[pr.checks] = (n[pr.checks] or 0) + 1 end
    if pr.review then n[pr.review] = n[pr.review] + 1 end
    if pr.conflict then n.conflict = n.conflict + 1 end
    if pr.isDraft then n.draft = n.draft + 1 end
  end
  local parts = {}
  local function add(mark, count, label)
    if count > 0 then
      table.insert(parts, mark)
      table.insert(parts, " " .. count .. " " .. label .. "  ")
    end
  end
  add(CHECK_MARK.fail, n.fail, "failing")
  add(CHECK_MARK.pending, n.pending, "pending")
  add(CONFLICT_MARK, n.conflict, "conflicts")
  add(REVIEW_MARK.changes, n.changes, "changes requested")
  add(REVIEW_MARK.required, n.required, "awaiting review")
  add(REVIEW_MARK.approved, n.approved, "approved")
  add(DRAFT("◌"), n.draft, "drafts")
  return parts
end

local function repo(self)
  return self.options.repo or self.state.repo or "*"
end

-- GraphQL rather than `gh search prs`, whose JSON has no checks or reviews.
local QUERY = [[
query($q: String!) {
  search(query: $q, type: ISSUE, first: 100) {
    nodes { ... on PullRequest {
      number title url isDraft updatedAt repository { name }
      reviewDecision mergeable
      commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
    } }
  }
}]]

local CHECKS = { SUCCESS = "pass", FAILURE = "fail", ERROR = "fail", PENDING = "pending", EXPECTED = "pending" }
local REVIEWS = { APPROVED = "approved", CHANGES_REQUESTED = "changes", REVIEW_REQUIRED = "required" }

-- Flattens a GraphQL node into the fields the block draws.
local function parse_pr(n)
  local commit = n.commits and n.commits.nodes[1]
  local rollup = commit and commit.commit.statusCheckRollup
  return {
    number = n.number, title = n.title, url = n.url, isDraft = n.isDraft,
    updatedAt = n.updatedAt, repository = n.repository,
    checks = rollup and CHECKS[rollup.state], -- nil: no checks ran
    review = REVIEWS[n.reviewDecision or ""], -- nil: no review rule
    conflict = n.mergeable == "CONFLICTING",
  }
end

-- Runs in a timer or key handler: draw can't wait on a command.
local function fetch(self)
  local q = "is:pr is:open author:@me archived:false"
  if repo(self) ~= "*" then q = q .. " repo:" .. repo(self) end
  local argv = { "gh", "api", "graphql", "-f", "q=" .. q, "-f", "query=" .. QUERY }
  self.cache.loading = true
  self:redraw()
  local r, err = rex.exec(argv, { env = ENV, timeout = 30 })
  self.cache.loading = false
  if not r then
    self.state.error = err
  elseif r.code ~= 0 then
    self.state.error = (r.stderr ~= "" and r.stderr or r.stdout):gsub("%s+$", "")
  else
    local prs = {}
    for _, n in ipairs(rex.json.decode(r.stdout).data.search.nodes) do
      table.insert(prs, parse_pr(n))
    end
    -- Most recently updated first; ISO 8601 timestamps sort as strings.
    table.sort(prs, function(a, b) return a.updatedAt > b.updatedAt end)
    self.state.prs = prs
    self.state.error = nil
    self.state.fetched_at = os.date("%H:%M")
  end
  self.state.sel = math.max(1, math.min(self.state.sel or 1, #(self.state.prs or {})))
  self:redraw()
end

local function selected(self)
  return (self.state.prs or {})[self.state.sel or 1]
end

local function move(self, by)
  local n = #(self.state.prs or {})
  self.state.sel = math.max(1, math.min((self.state.sel or 1) + by, math.max(n, 1)))
  self:redraw()
end

rex.block_type({
  name = "com.tom.gh.prs",
  title = "GitHub PRs",
  draw = function(self, frame)
    -- No hook runs when a block is created, so the first draw starts the polling.
    if not self.cache.timer then
      self.state.repo = repo(self)
      self:set_title("PRs " .. (repo(self) == "*" and "all" or repo(self)))
      self:after(0, function() fetch(self) end)
      self.cache.timer = self:every(REFRESH_SECS, function() fetch(self) end)
    end

    local all = repo(self) == "*"
    local prs = self.state.prs or {}
    local head, rest = frame:cut_top(2)
    local body, foot = rest:cut_bottom(1)
    head:print(1, 1, BOLD("My open PRs"), DIM("  " .. (all and "all repositories" or repo(self))))
    local status = self.cache.loading and "loading…"
      or (self.state.fetched_at and (#prs .. " · " .. self.state.fetched_at) or "")
    head:print_right(1, DIM(status))
    if #prs > 0 then head:print(1, 2, (unpack or table.unpack)(summary(prs))) end

    if self.state.error then
      body:print(1, 1, RED(rex.text.truncate(self.state.error, body.width)))
    elseif #prs == 0 then
      body:print(1, 1, DIM(self.state.prs and "No open PRs." or ""))
    else
      -- The title goes last, so a narrow block cuts it rather than the fixed
      -- columns. Drafts in yellow; the repository only when showing all.
      local rows = {}
      for i, pr in ipairs(prs) do
        local row = {
          CHECK_MARK[pr.checks] or DIM("·"),
          REVIEW_MARK[pr.review] or DIM("·"),
          pr.conflict and CONFLICT_MARK or " ",
          DIM("#" .. pr.number), DIM(pr.updatedAt:sub(1, 10)),
        }
        if all then table.insert(row, pr.repository.name) end
        table.insert(row, pr.isDraft and DRAFT(pr.title) or pr.title)
        rows[i] = row
      end
      body:list({
        items = rows,
        columns = all and { 1, 1, 1, 7, 10, 16, "auto" } or { 1, 1, 1, 7, 10, "auto" },
        selected = self.state.sel,
        selected_style = SELECTED,
      })
    end

    foot:hints({
      { key = "j/k", label = "move" },
      { key = "enter", label = "open" },
      { key = "y", label = "copy url" },
      { key = "r", label = "refresh" },
    })
  end,
  keys = {
    j = function(self) move(self, 1) end,
    k = function(self) move(self, -1) end,
    down = function(self) move(self, 1) end,
    up = function(self) move(self, -1) end,
    r = function(self) fetch(self) end,
    -- `open` runs where the server runs: the Mac, for the Rex app's server.
    enter = function(self)
      local pr = selected(self)
      if pr then rex.exec({ "open", pr.url }) end
    end,
    y = function(self)
      local pr = selected(self)
      if pr then self:copy(pr.url) end
    end,
  },
  methods = {
    -- rex block call prs -b <block>
    prs = {
      description = "List the PRs on screen",
      run = function(self) return { repo = repo(self), prs = self.state.prs or {} } end,
    },
  },
})
