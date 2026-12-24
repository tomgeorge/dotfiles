{ inputs, ... }:

let
  # MCP servers both Macs use. hey comes from the user's nix profile.
  sharedMcpModule =
    { config, ... }:
    {
      pi.mcpServers = {
        hey = {
          command = "${config.home.profileDirectory}/bin/hey";
          args = [
            "mcp"
            "--read-only"
            "--domains"
            "threads,search,boxes"
          ];
          env.HEY_NONINTERACTIVE = "1";
        };
        hey-triage = {
          command = "${config.home.profileDirectory}/bin/hey";
          args = [
            "mcp"
            "--domains"
            "contacts"
          ];
          env.HEY_NONINTERACTIVE = "1";
        };
        todoist.url = "https://ai.todoist.net/mcp";
        # Fantastical's bundled helper. Servers that read its database directly
        # are blocked by macOS's protection of other apps' group containers.
        fantastical.command = "/Applications/Fantastical.app/Contents/Helpers/FantasticalMCP.app/Contents/MacOS/FantasticalMCP";
      };
    };
in
{
  flake.modules.homeManager = {
    # pi, its settings, and its resources. Nix owns settings.json and mcp.json
    # read-only: pi can't persist /model, /settings, or `pi install` changes, so
    # make lasting changes here, and per-project ones in .pi/settings.json.
    pi =
      {
        config,
        lib,
        pkgs,
        ...
      }:
      let
        # From nixpkgs, not llm-agents: its pi is a compiled binary without the
        # npm package and type declarations that pi/extensions type-checks against.
        pi = pkgs.pi-coding-agent;
        json = pkgs.formats.json { };

        # Exact versions and commits: pi never updates a pinned package, so
        # packages change only when this list does.
        packages = [
          "npm:@gotgenes/pi-anthropic-auth@3.4.3"
          "npm:pi-google-workspace@1.0.1"
          # ask_user_question: lets the agent stop and ask with options instead of guessing.
          "npm:@juicesharp/rpiv-ask-user-question@2.16.0"
          # Local push-to-talk dictation into the prompt (Ctrl+Space or /voice).
          "npm:@earendil-works/pi-voice@0.2.0"
          "git:github.com/samber/cc-skills-golang@bb1d43d98a3f8ab639a0042f90d0ec524e39a477"
          # Rex-backed agents, side chats, and shell jobs. They need pi running inside Rex.
          "git:github.com/maxpaulus43/pi-rex-agents@ab7e5d71f002d34ff4dc331a20df5e6d65317d84"
          # Fork until maxpaulus43/pi-rex-btw#3 merges: upstream /btw passes a block ID as the Rex session.
          "git:github.com/tomgeorge/pi-rex-btw@f68ff18b1b1d85051e3fa30bac3d57e964703153"
          "git:github.com/maxpaulus43/pi-rex-shell@197d6d474b24e2488737bea4d7bb9490afa86486"
          # Web tools for scouts (and main sessions); search works keyless through Exa MCP.
          "npm:pi-web-access@0.48.0"
          # Ruleset for writing the least code that works; Claude Code gets it in dev.nix.
          "npm:@dietrichgebert/ponytail@5.3.3"
        ];

        settings = {
          # pi records the last version whose changelog it showed; it can't
          # write that here, so match the installed pi to keep it quiet.
          lastChangelogVersion = pi.version;
          theme = "dark";
          defaultProvider = "anthropic";
          defaultModel = "claude-opus-5-5";
          defaultThinkingLevel = "medium";
          defaultProjectTrust = "ask";
          enableInstallTelemetry = false;
          compaction.enabled = true;
          retry.enabled = true;
          inherit packages;
        };

        # Extensions under development stay editable in the repo: live symlinks
        # into the checkout, not store copies, so an edit needs only /reload.
        # run-panel isn't listed: it's a library the others import by path.
        dotfiles = "${config.home.homeDirectory}/git/dotfiles";
        live = path: config.lib.file.mkOutOfStoreSymlink "${dotfiles}/${path}";
        # Machines without the checkout get a store copy instead of a live link.
        agentsMd = if config.pi.liveLinks then live "pi/AGENTS.md" else ../../../pi/AGENTS.md;
        extensions = [
          "advisor"
          "crew"
          "excerpt"
          "goal"
          "handoff"
          "hey-organize"
          "mcp-confirm"
          "rex-session"
          "subagent"
          "vi-mode"
          "watch"
          "writing-style"
        ];
      in
      {
        options.pi.mcpServers = lib.mkOption {
          type = lib.types.attrsOf json.type;
          default = { };
          description = "MCP servers for ~/.pi/agent/mcp.json. The file is left alone when empty.";
        };
        options.pi.skills = lib.mkOption {
          type = lib.types.listOf lib.types.str;
          default = [ ];
          description = "Skills under agents/skills to link into ~/.claude/skills and ~/.pi/agent/skills. Definitions from several modules add up.";
        };
        options.pi.liveLinks = lib.mkOption {
          type = lib.types.bool;
          default = pkgs.stdenv.hostPlatform.isDarwin;
          description = "Link pi's resources and skills from ~/git/dotfiles. Needs that checkout.";
        };

        config = lib.mkMerge [
          {
            home.packages = [
              pi
              # ACP adapter, so Axel can run pi as a managed agent.
              pkgs.pi-acp
            ];
            home.file.".pi/agent/settings.json".source = json.generate "pi-settings.json" settings;
            # One set of instructions for pi and Claude Code.
            home.file.".pi/agent/AGENTS.md".source = agentsMd;
            home.file.".claude/CLAUDE.md".source = agentsMd;
            # Skills every machine gets; piWork adds the work-only ones.
            pi.skills = [
              "arts-artifact"
              "arts-report"
              "google-style"
              "rex"
              "simple-code"
              "weekly-review"
              "writing-clearly-and-concisely"
            ];
          }

          # Third-party skill, pinned to a commit and linked from the store.
          (
            let
              skill = "${
                pkgs.fetchFromGitHub {
                  owner = "janestreet";
                  repo = "agent_skills";
                  rev = "45a7e47ad18b692e0df94df5619bc38b482f3d51";
                  hash = "sha256-Pqx/s/QdyNF63jaYKomoSoYDZM/Sdl5+7g05GesJRSw=";
                }
              }/socratic-tutor";
            in
            {
              home.file.".claude/skills/socratic-tutor".source = skill;
              home.file.".pi/agent/skills/socratic-tutor".source = skill;
            }
          )

          (lib.mkIf (config.pi.mcpServers != { }) {
            home.file.".pi/agent/mcp.json".source = json.generate "pi-mcp.json" {
              mcpServers = config.pi.mcpServers;
            };
          })

          (lib.mkIf config.pi.liveLinks {
            # ~/.claude/skills used to be one link to the checkout. Left in
            # place, the per-skill links below are written through it into the
            # checkout, so remove it first. It is only a link; once a machine
            # has switched, the path is a directory and this does nothing.
            # shortcut: remove once every machine has switched.
            home.activation.unlinkClaudeSkillsDir = lib.hm.dag.entryBefore [ "checkLinkTargets" ] ''
              if [ -L "$HOME/.claude/skills" ]; then
                run rm "$HOME/.claude/skills"
              fi
            '';
            home.file = {
              ".pi/agent/prompts".source = live "pi/prompts";
              # Agent definitions for pi-rex-agents; same names override its bundled ones.
              ".pi/agent/agents".source = live "pi/agents";
              ".pi/agent/retro".source = live "pi/retro";
              ".pi/agent/leader.json".source = live "pi/leader.json";
              # Live, not a store copy: pi-web-access's curator writes its provider choice back here.
              ".pi/agent/web-search.json".source = live "pi/web-search.json";
            }
            // lib.listToAttrs (
              map (
                name: lib.nameValuePair ".pi/agent/extensions/${name}" { source = live "pi/extensions/${name}"; }
              ) extensions
            )
            # Each skill goes into the folder each harness reads by default, one
            # link per skill so a machine gets only the skills its modules list.
            # ~/.agents/skills is left to skill installers.
            // lib.listToAttrs (
              lib.concatMap (name: [
                (lib.nameValuePair ".claude/skills/${name}" { source = live "agents/skills/${name}"; })
                (lib.nameValuePair ".pi/agent/skills/${name}" { source = live "agents/skills/${name}"; })
              ]) config.pi.skills
            );
          })

          # terminal-browser ships its skill; terminal.nix installs it on the Macs only.
          (lib.mkIf pkgs.stdenv.hostPlatform.isDarwin (
            let
              skill = "${
                inputs.self.packages.${pkgs.stdenv.hostPlatform.system}.terminal-browser
              }/share/terminal-browser/skills/default/terminal-browser";
            in
            {
              home.file.".claude/skills/terminal-browser".source = skill;
              home.file.".pi/agent/skills/terminal-browser".source = skill;
            }
          ))
        ];
      };

    # MCP servers per machine. Both need hm.pi, which hm.headless imports.
    piPersonal =
      {
        config,
        lib,
        pkgs,
        ...
      }:
      let
        amazon-orders-mcp = pkgs.callPackage ../../pkgs/amazon-orders-mcp.nix { };
      in
      {
        imports = [ sharedMcpModule ];

        # On PATH for `amazon-orders login`, which saves the session the server reuses.
        home.packages = [ amazon-orders-mcp ];

        pi.mcpServers = {
          # Reads Amazon orders to categorize YNAB transactions. It takes no
          # credentials: it reuses the session in ~/.config/amazonorders.
          amazon-orders.command = lib.getExe amazon-orders-mcp;
          # Claude Desktop's Notes extension, which the weekly-review skill was
          # written against; it exists only while Claude Desktop has it installed.
          apple-notes = {
            command = "${config.home.profileDirectory}/bin/node";
            args = [
              "${config.home.homeDirectory}/Library/Application Support/Claude/Claude Extensions/ant.dir.ant.anthropic.notes/server/index.js"
            ];
          };
          ynab = {
            command = "${config.home.profileDirectory}/bin/npx";
            args = [
              "-y"
              "ynab-mcp-server@0.7.1"
            ];
            env.YNAB_API_TOKEN = "!security find-generic-password -s ynab-api-token -w";
          };
        };
      };

    piWork = {
      imports = [ sharedMcpModule ];
      # Helpers on Gemini and Codex for work tasks; not on personal machines.
      pi.skills = [ "neon-dispatch" ];
      pi.mcpServers = {
        slack = {
          url = "https://mcp.slack.com/mcp";
          description = "Search and read Slack messages, threads, channels, canvases, and users";
          oauth = {
            clientId = "2308507492912.12258429359652";
            callbackUrl = "http://localhost:53682/callback";
          };
        };
        glean = {
          url = "https://chainguard-be.glean.com/mcp/default";
          description = "Search Chainguard's internal docs, wikis, tickets, and other company knowledge";
        };
      };
    };
  };
}
