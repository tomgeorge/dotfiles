# MCP confirm

Asks before pi runs any MCP tool that its server doesn't mark read-only
(`readOnlyHint`). The prompt shows the tool's one-line description and its
arguments in a boxed key/value table that wraps to the terminal width, with
nested objects flattened to dotted keys. Below it, numbered Allow and Deny
rows work like ask_user_question: Allow starts focused, up/down move, Enter
picks the focused row, 1 or 2 picks directly, and Esc denies. While it waits,
pi reports itself blocked (OSC 7501), so Rex marks the tab. RPC clients get Pi's plain Yes/No confirm with the same table as text.
Calls from codemode scripts
are gated too. Without a UI (print mode), those calls are blocked.

Todoist task writes (`add_tasks`, `update_tasks`, `reschedule_tasks`,
`complete_tasks`, `uncomplete_tasks`, `delete_object`) get one row per task
instead: the task's name, then the fields the call sets, with project, section,
and parent IDs shown as names. Names come from Todoist's earlier results in the
session (`find_tasks` and the like), not from the model's arguments; an ID
Todoist hasn't returned yet shows as `#<id>`.

YNAB writes show plan, account, payee, and category IDs as names, and
transaction IDs as `date · payee · amount · account · category`, learned the
same way from YNAB's earlier results (`ynab_list_categories`,
`ynab_get_transactions`, `ynab_suggest_categories`, and the like). Bulk approvals
and category suggestions get one row per transaction; suggestions leave out the
content fingerprint, which guards the write but isn't written.

Learned names are saved to the session as `mcp-confirm-names` custom entries
(not part of the model's context) and rebuilt from the current branch on
start, so `/reload`, resume, and fork keep them. YNAB's plan name comes only
from `ynab_list_plans`, and `ynab_get_transactions` omits category, account,
and payee IDs, so those names come from the list tools.

The hints are the server's claim, not verified. A tool without them counts as
a write.

`nix/modules/features/pi.nix` links this directory to `~/.pi/agent/extensions/mcp-confirm`. Run
`/reload` in open sessions after linking.

## Slack

pi connects to Slack's hosted MCP server (`https://mcp.slack.com/mcp`) with its
built-in MCP support. Slack's search and read tools are marked read-only.
Sending, drafting, reacting, and editing canvases or lists ask first.

### Create the Slack app

Slack allows MCP access only from an internal or Marketplace app, and it
doesn't support dynamic client registration, so pi needs a registered app's
client ID. If you can't create apps, ask a workspace admin.

Create the app at <https://api.slack.com/apps> from this manifest (**From a
manifest**), then install it to the workspace:

```json
{
  "display_information": { "name": "pi" },
  "oauth_config": {
    "redirect_urls": ["http://localhost:53682/callback"],
    "scopes": {
      "user": [
        "canvases:read", "canvases:write",
        "channels:history", "channels:read", "channels:write",
        "chat:write", "emoji:read", "files:read", "files:write",
        "groups:history", "groups:read", "groups:write",
        "im:history", "im:read", "im:write",
        "lists:read", "lists:write",
        "mpim:history", "mpim:read", "mpim:write",
        "reactions:read", "reactions:write",
        "search:read.files", "search:read.im", "search:read.mpim",
        "search:read.private", "search:read.public", "search:read.users",
        "users:read", "users:read.email"
      ]
    },
    "pkce_enabled": true
  },
  "settings": { "org_deploy_enabled": false, "socket_mode_enabled": false, "token_rotation_enabled": false }
}
```

With `pkce_enabled`, pi needs no client secret. Slack can't undo this setting
without a support request.

### Configure pi

Add the server to `~/.pi/agent/mcp.json`. The file isn't in this repo because
the client ID belongs to a work workspace, and pi doesn't expand variables in
`oauth.clientId`.

```json
{
  "mcpServers": {
    "slack": {
      "url": "https://mcp.slack.com/mcp",
      "description": "Search and read Slack messages, threads, channels, canvases, and users",
      "oauth": {
        "clientId": "<client ID from the app's Basic Information page>",
        "callbackUrl": "http://localhost:53682/callback"
      }
    }
  }
}
```

Set `callbackUrl` explicitly. It must match the app's redirect URL, and
`pi mcp add --oauth-callback-port` would use `127.0.0.1` instead of
`localhost`.

Then sign in and check the connection:

```sh
pi mcp login slack
pi mcp list
```

pi stores the tokens in `~/.pi/agent/mcp-auth.json`.

### Troubleshoot sign-in

- `redirect_uri` mismatch: make `callbackUrl` match a redirect URL on the app.
- `invalid_scope`: pi requests every scope Slack advertises. If the app has
  fewer, set `oauth.scope` to its user scopes, separated by spaces.
- Client secret errors: the app doesn't use PKCE. Add `oauth.clientSecret`,
  which accepts `${VAR}` or `!command`.

## Allowlist

`readonly.json` lists MCP tools you vouch for as read-only when their server
doesn't mark them (exact names, or a prefix ending in `*`). They run without
confirmation, including in print mode, which headless jobs rely
on. Fantastical's `queryCalendars`, `queryCalendarSets`,
`queryCalendarItems`, and `findAvailableTimes` tools are listed because the
server sets no hints. All of clojure-mcp's tools (`mcp__clojure_mcp__*`)
are listed although `clojure_eval` and `paren_repair` can write.
`clojure_eval` evaluates code in a local dev REPL and `paren_repair` rewrites a
Clojure file's delimiters, which is no riskier than the ungated `bash` and
`edit` tools. A prompt on every evaluation would make REPL-driven work
unusable. The server is configured only in projects that use it (their
`.pi/mcp.json`). Keep the list short: a wrong entry lets a write through.
