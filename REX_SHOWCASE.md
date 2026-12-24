# Rex showcase picks

Catalogued from the Rex beta Discord `#showcase` channel (posts 10/21/26 – 11/20/26).
Also see the community index: https://github.com/beejmaxx/awesome-rex

## Start here (best fit for nvim + ricing + heavy agent use + remote workloads)

| Tool | Why |
|---|---|
| [neopane](https://github.com/ian-pascoe/neopane) | One Neovim, every split a real Rex block. Rust rewrite of neorex; also tmux/zellij/herdr. |
| [rex-navigator.nvim](https://github.com/baggiponte/rex-navigator.nvim) / [smart-splits rex backend](https://github.com/rawnly/smart-splits-backend-rex) | ctrl-hjkl across nvim windows and Rex panes. |
| [rexmod](https://github.com/alpcanaydin/rexmod) | See what the agent changed, review in Neovim, send comments back. Claude/Codex/OpenCode/Pi. |
| [pi-rex-agents (maxpaulus43)](https://github.com/maxpaulus43/pi-rex-agents) | Pi subagents in minimized floating panes; can spawn on **other Rex hosts**. Same author: [pi-rex-shell](https://github.com/maxpaulus43/pi-rex-shell), [pi-rex-btw](https://github.com/maxpaulus43/pi-rex-btw). |
| [magi](https://github.com/felitrejos/magi) | Agents across all your machines; hand sessions off to the box that fits. Has a CLI + MCP. |
| [barbasol-can](https://github.com/pthm/barbasol-can) | Move a running agent session between Rex hosts. |
| [rexume](https://github.com/Entwining/rexume) | Restore workspaces **and** Claude/Codex/Pi/omp conversations after server restart. |
| [rex-worktrunk](https://github.com/haxybaxy/rex-worktrunk) | worktrunk-driven worktree pickers, one Rex session per worktree. |
| [rex-iroh](https://tangled.org/isaaccorbrey.com/rex-iroh) | Connect Rex clients/servers via iroh (alt to Tailscale/SSH tunnels). |
| [rex-mcp-bridge](https://github.com/fatwang2/rex-mcp-bridge) | MCP server so remote agents run commands on your Rex hosts (tsnet + OAuth). Good model for the reviewbot. |

## Neovim
- [neorex](https://github.com/alexrlocke/neorex) – Rex-native Neovim frontend: splits and floats as Rex panes (the original).
- [neopane](https://github.com/ian-pascoe/neopane) – Rust fork of neorex, multi-multiplexer.
- [rex-navigator.nvim](https://github.com/baggiponte/rex-navigator.nvim), [nvim-rex](https://github.com/theboxer/nvim-rex), [smart-splits-backend-rex](https://github.com/rawnly/smart-splits-backend-rex) – seamless nav/resizing.
- [colorrex.nvim](https://github.com/reklai/colorrex.nvim) – Neovim follows Rex/Ghostty theme changes.
- [lazyrex](https://github.com/omenlog/lazyrex) – lazygit in a floating pane, jumps back to the launching nvim; minimizes instead of quitting. Variant gist: [rmcky](https://gist.github.com/mcky/e0119af9631ac6f22dc18727951a0ea2).
- [rex-copy-mode](https://github.com/CJNE/rex-copy-mode) – tmux-style copy mode backed by nvim, keeps colors.
- [reviewr.nvim](https://github.com/paul-enz/reviewr.nvim), [rex-annotation](https://github.com/arrokh/rex-annotation) – annotate diffs/agent replies in nvim, send to agent.
- Helix equivalent: [crespo's client-server helix](https://github.com/david-crespo/helix/tree/client-server).
- Emacs: [rexel](https://github.com/dakra/rexel) – full Rex client in Emacs (Linux/Windows too).

## Reviewing agent output
- [rexmod](https://github.com/alpcanaydin/rexmod) – changes → nvim review → comments back.
- [rexamine](https://github.com/segersniels/rexamine) – t3code-style diff pane, line comments to the prompt, PR comments, built-in skill.
- [annorex](https://github.com/devararishivian/annorex) – select text in replies/files, batch notes back. Claude/Codex/Pi/OpenCode.
- [rexdiff (rednafi)](https://github.com/rednafi/rexdiff) – herdr-reviewr port.
- [rexdiff (victorvf)](https://github.com/victorvf/rexdiff) – lazygit-lite: stage, discard, commit, branches.
- [cc-sidecar / rex-extensions](https://github.com/evgeny-golubev/rex-extensions) – Claude side pane: context, permissions, subagents, diffs, artifacts.
- [rexq](https://github.com/tfcace/rexq) – inbox of questions/decisions agents leave you; snooze, answer, jump.
- [ah](https://github.com/david-crespo/ah) – local server routing UI tools (dashboard, diff, md) back to agent sessions.
- [amber](https://amber.benhid.dev/) – suggests CLAUDE.md edits after idle sessions.
- [tuicr Rex support](https://github.com/agavra/tuicr/pull/821).

## Pi-specific
- [pi-rex-agents (maxpaulus43)](https://github.com/maxpaulus43/pi-rex-agents), [pi-rex-agents (JohnWJ-co)](https://github.com/JohnWJ-co/pi-rex-agents), [pi-rexagents (sutekimeppou)](https://github.com/sutekimeppou/pi-rexagents) – subagents in Rex panes (compare all three).
- [pi-rex-shell](https://github.com/maxpaulus43/pi-rex-shell) / [pi-nightwatch](https://github.com/MrZLeo/pi-nightwatch/blob/main/DESIGN.md) – background shells in minimized panes the agent can poll.
- [pi-rex-btw](https://github.com/maxpaulus43/pi-rex-btw) – quick side chat in a floating pane.
- [pi-rex-terminal](https://github.com/schpet/pi-rex-terminal) – `!` commands run in a real Rex terminal.
- [Runbook extension](https://github.com/polo871209/dotfiles/commit/2cd6a97820da24b7f4e1f2e3bdae943ff9d6e9ca) – agent output as clickable, runnable steps.
- [rex-markdown](https://github.com/jal-co/jalco-dotfiles/tree/main/tools/rex-markdown) – inline md viewer via pi extension.
- p2 + Rex panes (harrhy, no repo) – pi-durable sessions synced web ↔ TUI.

## Remote machines & multi-host agents
- [magi](https://github.com/felitrejos/magi) – cross-machine overview, handoff, CI offload to linux box.
- [barbasol-can](https://github.com/pthm/barbasol-can) – smuggle Claude/Codex/opencode sessions between hosts.
- [rex-mcp-bridge](https://github.com/fatwang2/rex-mcp-bridge), [rex-grokbot-bridge](https://github.com/smarzban/rex-grokbot-bridge) – let remote/bot agents drive Rex over Tailscale.
- [rex-teams](https://github.com/campfireshuffle/rex-teams) – harness-agnostic subagents, teams, **timers** (agent wakes itself up). Good for a scheduled reviewbot.
- [bullpen](https://github.com/jacobabahn/bullpen) – coordinator agent + workers, each in a pane.
- [axel](https://axel.md/) – threads + named agents, other machines over Tailscale.
- [rex-iroh](https://tangled.org/isaaccorbrey.com/rex-iroh) – iroh transport.
- [courier](https://github.com/abhi-reducto/courier) – send files to Tailscale hosts and paste the path into the agent.
- [rex-image-paste](https://github.com/pablasso/rex-image-paste) – paste images onto remote hosts.
- [sshpick](https://github.com/calvindotnow/sshpick) – SSH host picker, reconnects.
- [ha-rex-server](https://github.com/aranw/ha-rex-server) – Rex server on Home Assistant. E2B sandboxes with Rex server (Mish, no repo).
- [rex-tg](https://github.com/arrokh/rex-tg) – drive agents via Telegram. [milo](https://github.com/mcc0x/milo) forwards alerts to Telegram/Discord.
- [rex-agent-relay](https://github.com/civitaspo/rex-agent-relay) – hand work between Claude and Codex.

## Agent status dashboards
- [rexboard](https://github.com/vanducng/rexboard) – one board across hosts; answer or jump.
- [rex-agents (irfn)](https://github.com/irfn/rex-agents), [tap](https://github.com/ahmedelgabri/tmux-agent-panel), [tea](https://github.com/ianiv/tea), [rexagents](https://github.com/fcibecchini/rexagents) – agent lists/pickers.
- [buddr](https://github.com/jsyrovy/buddr) – pixel-art menu-bar buddy, all hosts, read-only.
- [rex-radar](https://github.com/hecspc/rex-radar) – menu bar, iPad, Watch.
- [rex-orbit](https://github.com/benhid/rex-orbit), [crab-pond](https://github.com/evgeny-golubev/rex-extensions), [pokemon-rex](https://github.com/anthonymq/pokemon-rex) – fun status visuals.
- [rexpad](https://github.com/almonk/rexpad) – live agent todo list (kitty graphics); template many others built on.
- [rexamp](https://github.com/chrisdmacrae/rexamp), [rexjump-for-vibeisland](https://github.com/mvdevries/rexjump-for-vibeisland), [rex-tail](https://github.com/travelingflwr/rex-tail) – macOS HUDs.
- [notirex](https://github.com/omenlog/notirex) – Rex-style notifications from plugins.
- [attn](https://samsar.dev/attn/), [shepherd](https://github.com/freethinkel/shepherd), [herdr-app rex backend](https://github.com/nicosuave/herdr-app/tree/rex-backend), [DeckShep](https://github.com/kotler/DeckShep).

## Session restore
- [rexume](https://github.com/Entwining/rexume) – conversations + layout, smart continuation.
- [rexurrect](https://github.com/cemcatik/rexurrect) – snapshots + scrollback.
- [rex-resurrect](https://github.com/ekristen/rex-resurrect), [rex-agents (oliver-kriska)](https://github.com/oliver-kriska/rex-agents) (park/reopen projects), [rex-agent-resume](https://github.com/YangJonghun/rex-agent-resume) (18 agents), [rex-recover](https://github.com/nexxai/rex-recover), [rex-sessions](https://github.com/AlbertoBarrago/rex-sessions), [rex-restore-claude](https://github.com/marfillaster/rex-restore-claude), [rex-agent-archive](https://github.com/unknowntheory/rex-agent-archive).
- [herdr2rex](https://github.com/tornikegomareli/herdr2rex) – migrate herdr sessions.
- [agent_fork.lua](https://github.com/gjermundgaraba/.dotfiles/blob/main/home/.config/rex/agent_fork.lua) – fork the agent conversation in a pane into a split (Claude/Codex/pi).

## Sessions, projects, worktrees
- [rex-worktrunk](https://github.com/haxybaxy/rex-worktrunk), [rex-worktrees](https://github.com/samuelho-dev/rex-worktrees) (jj support, cross-machine), [rex-projects](https://github.com/almonk/rex-projects), [rex-launch](https://github.com/nicosuave/rex-launch) (composer popup → agent in new worktree), [raptor](https://github.com/alienxp03/raptor), [rex-config](https://github.com/johnstegeman/rex-config) (beads + worktrunk).
- Sessionizers: [rex-sessionizer (haxybaxy)](https://github.com/haxybaxy/rex-sessionizer), [rex-sessionizer (0xViva)](https://github.com/0xViva/rex-sessionizer), [sex](https://github.com/rtuszik/sex) (sesh-based), [resh](https://github.com/CruelAddict/resh), [rex-sessions (arnold-c)](https://github.com/arnold-c/rex-sessions) (pinned, host-aware), [kahiok sesh picker](https://github.com/search?q=repo%3Amadmaxieee%2Fnix-config+path%3Adotfiles%2Frex%2F*+sesh&type=code) (nix-config), [evantravers zoxide hook](https://github.com/evantravers/dotfiles/commit/4687a0046b793bcf616f01609a84e55d46530376).
- Layouts: [rex-workspaces](https://github.com/agarun/rex-workspaces), [rexp](https://github.com/itsjustaplant/rexp) (YAML), [rex-hatch](https://github.com/gcacoutinho/rex-hatch), [ghostmux](https://github.com/jackkeller/ghostmux).
- Pickers: [pane-switcher-for-rex](https://github.com/Kristijan/pane-switcher-for-rex), [raycast-rex-sessions](https://github.com/esttorhe/raycast-rex-sessions), [rex-sessions-alfred](https://github.com/LouLouLibs/rex-sessions-alfred).

## Hints, copy, URLs
- [rex-hints](https://github.com/jmayaalv/rex-hints) (hints + ace-jump), [rex-fingers](https://github.com/xeind/rex-fingers), [rex-thumbs](https://github.com/chaosteil/rex-thumbs) (pure Lua).
- [rex-open](https://github.com/HaydenMeloche/rex-open) – open files/dirs/commands from agent output.
- [rex-opener](https://github.com/shaheislam/rex-opener), [rex-fzf-url](https://github.com/devert/rex-fzf-url).
- [exec-and-paste gist](https://gist.github.com/mcky/df743325477bdebde985e3196dc67691) – paste command stdout mid-prompt.
- [fzf history](https://gist.github.com/alessaba/4364e323c1f8e1a049333c599a1d3c4a).

## Floating panes & TUI launchers
- [rexkit](https://github.com/snipeship/rexkit) – zellij-style floats, cross-pane search, hints, tmux keybinds.
- [RAFT](https://github.com/theboxer/raft) – 9 persistent floating terminal slots.
- [rex-floaters](https://github.com/enkelm/rex-floaters) – lazygit/yazi/btop floats that auto-close.
- [RexDeck](https://github.com/Mathews-Tom/RexDeck) – 25 TUI integrations from the palette.
- [persistent float gist](https://gist.github.com/abizer/ce462d8b8e858b132b515fc55a61bb54), [golden_ratio.lua](https://github.com/fozcodes/.dotfiles/blob/main/config/rex/golden_ratio.lua), [tab-numbers](https://github.com/manishprivet/.dotfiles/tree/main/.config/rex/extensions/tab-numbers), [benkyd hjkl pane switcher](https://github.com/benkyd/dotfiles/tree/master/home/common%40macos/.config/rex).
- [rex_plugins](https://github.com/alessaba/rex_plugins) – docker shell, venv activator.
- [milo](https://github.com/mcc0x/milo) – file tree, git diff/history, usage panes; per-project layouts.

## Previews & media (kitty graphics)
- Markdown: [rdxt](https://github.com/travelingflwr/rex-doc), [md-viewer](https://github.com/good-banana/rexworks/tree/main/md-viewer), [mddog](https://github.com/qu8n/mddog), [tkmp](https://github.com/tfcace/tkmp) (Mermaid), [rex-md-viewer](https://github.com/zztkm/rex-md-viewer).
- [leaf](https://github.com/DeepanshuMishraa/leaf) – PDFs/EPUB/articles, diff review, Excalidraw board with agent.
- [rex-typst](https://github.com/CiaranMcDonnell/rex-typst), [rextex](https://github.com/shinmohuang/rextex) (LaTeX in place).
- [rex-canvas](https://github.com/AlbertoBarrago/rex-canvas), [rexshow](https://github.com/wcwung/rexshow), [peek](https://github.com/terryops/peek) – agent shows diagrams/screenshots.
- Wild: [terminal-browser](https://terminal-browser.com/), KittyBrowser, [rex-sim](https://github.com/wobsoriano/rex-sim), [scrcpyt](https://github.com/leset0ng/scrcpyt), [krd](https://github.com/zzjcool/krd) (macOS desktop over SSH), [heypad](https://github.com/travelingflwr/heypad) (HEY mail).

## Themes & ricing
- [rexeme](https://github.com/DeepanshuMishraa/rexeme) – sync Rex theme to 52 apps.
- [rex-themes](https://github.com/AlbertoBarrago/rex-themes), [rex-theme-importer](https://github.com/alexrlocke/rex-theme-importer), [theherk ghostty→rex settings.lua](https://github.com/theherk/commons/blob/main/.config/rex/settings.lua), [catppuccin port](https://github.com/Yahddyyp/rex).
- [rex-shaders](https://github.com/snipeship/rex-shaders), [rex-nobeta-icon](https://github.com/Stanzilla/rex-nobeta-icon).
- Example init.lua dotfiles: [polo871209](https://github.com/polo871209/dotfiles/blob/main/rex/init.lua), [thomastaylor312 home-manager](https://github.com/thomastaylor312/home-manager/blob/6b454da1af05acf4bbb055faa63877e582aa2176/files/rex/init.lua#L285) (nix!).

## Hardware
- [rex-micro](https://github.com/JiehoonKwak/rex-micro), [creator-micro-agents](https://github.com/codwats/creator-micro-agents), [DeckShep](https://github.com/kotler/DeckShep) (Stream Deck), [logi-rex](https://github.com/aruniverse/logi-rex), [cheap-rex-display](https://github.com/yethranayeh/cheap-rex-display) (ESP32).

## Other clients
- Linux: [rex-client-linux-temp](https://github.com/moejay/rex-client-linux-temp), [rexia](https://github.com/hackrdotsh/rexia), [rexnux](https://trylle.com/m-i-z-u-k-i/rexnux), [rexel](https://github.com/dakra/rexel) (Emacs).
- Android: [rexling](https://github.com/shulhi/rexling) / [Rexling M](https://github.com/mikeyobrien/rexling/releases/latest), [rexc](https://github.com/Nam0101/rexc), [rexpocket](https://github.com/leizhiyuan/rexpocket), [rhubarb](https://github.com/Joshua-Wise/rhubarb), [TermRover](https://termrover.sh/blog/rex-on-android-and-ios/).

## Usage tracking
- [agentmeter](https://github.com/SaeedNoshadi89/agentmeter), [rex-usage](https://github.com/AlbertoBarrago/rex-usage), [ai-usage](https://github.com/trishtzy/ai-usage), [milo](https://github.com/mcc0x/milo).

## Building plugins (libraries, infra)
- [rexuikit](https://github.com/dphaener/rexuikit) – Go toolkit for floating layers + control client.
- [rexui](https://github.com/Akzestia/rexui) – Lua UI lib.
- [LazyRex](https://github.com/lazy-rex/LazyRex) – plugin hub: versioning, cross-server messaging, per-plugin DBs.
- Plugin managers: [amber](https://github.com/rawnly/amber).
- [nurx](https://github.com/fdncred/nu-rex-integration) – Nushell integration (good reference for `rex do` + pickers).
- [hermes-rex](https://github.com/vanhoof/hermes-rex), [clauth plugin](https://github.com/uwuclxdy/clauth/pull/149), [cherry pi](https://cherrypi.tech/blog/controlling-the-tui-and-rex-with-lua/).
- OSC 7501 support tracker: [areweosc7501yet.com](https://areweosc7501yet.com/) (has nix pages); [clnkr](https://clnkr.ai/); [rake-osc7501](https://github.com/cosgroveb/rake-osc7501); tmux program-status forwarding (Brian Cosgrove).
- Demo-scripting with the rex CLI: [aschwartz video](https://www.youtube.com/watch?v=DxnJ5UVggow).

## Misc
- [rex8s](https://github.com/vitalbh/rex8s) – one k8s cluster per pane, Flux.
- [Pulse](https://github.com/fatwang2/Pulse/tree/main/rex) – tickers. [rex-netinfo](https://github.com/aancw/rex-netinfo). [things-viz](https://github.com/david-crespo/things-viz). [tyd](https://github.com/fdaio/tyd). [zflash](https://github.com/arastu/zflash). [ghfetch](https://github.com/Yahddyyp/ghfetch). [opscope](https://github.com/stealth-factory/opscope). [rex-docs-zh](https://github.com/lingengyuan/rex-docs-zh). [gitter](https://getgitter.pages.dev/). [volant](https://usevolant.com/). [rex-pokemon](https://github.com/anthonymq/pokemon-rex). [DOOM fire](https://github.com/sylr/DOOM-fire-zig). [snipetype](https://github.com/snipeship/snipetype).
- [awesome-tern](https://github.com/theblazehen/awesome-tern) – inspiration from a sibling terminal.
