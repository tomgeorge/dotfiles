{ inputs, ... }:

{
  flake.modules = {
    homeManager.claudeCode =
      { pkgs, ... }:
      {
        programs.claude-code = {
          enable = true;
          package = inputs.llm-agents.packages.${pkgs.stdenv.hostPlatform.system}.claude-code;
          # Merge into settings.json rather than own it: Claude Code writes
          # /model, /plugin, and other changes back to the file.
          mutableSettings = true;
          # Pinned local marketplaces. Claude Code copies an enabled plugin into
          # its cache, so after bumping a rev run `claude plugin update <name>`.
          marketplaces.ponytail = pkgs.fetchFromGitHub {
            owner = "DietrichGebert";
            repo = "ponytail";
            tag = "v5.3.3";
            hash = "sha256-CY0EifTY0UVc6/FPGVJjEfYEf/8QLsINQmoYYKZYh98=";
          };
          settings = {
            enabledPlugins."ponytail@ponytail" = true;
            # Tell Rex how to resume this Claude session after a server restart
            # or VM recreate; harmless outside Rex.
            hooks.SessionStart = [
              {
                hooks = [
                  {
                    type = "command";
                    command = "/bin/sh -c 'rex __internal session-start --agent claude 2>/dev/null || true'";
                    timeout = 5;
                  }
                ];
              }
            ];
          };
        };
      };

    homeManager.dev =
      {
        config,
        lib,
        pkgs,
        ...
      }:
      let
        inherit (config.user) userFullName userEmail gpgKeyId;
        hasGpgKey = gpgKeyId != null;
        # ketch 0.14.0's tests isolate config via XDG_CONFIG_HOME, which Go
        # ignores on macOS, so they write to the read-only sandbox $HOME and
        # fail. The binary itself is fine. Drop once nixpkgs fixes the package.
        ketch = pkgs.ketch.overrideAttrs { doCheck = false; };
        # Agent CLIs (and hunk) move faster than nixpkgs, and the org enforces a
        # minimum Claude Code version; see the llm-agents input in flake.nix.
        llm = inputs.llm-agents.packages.${pkgs.stdenv.hostPlatform.system};
      in
      {
        imports = [ inputs.self.modules.homeManager.claudeCode ];

        home.sessionVariables = {
          "EDITOR" = "nvim";
          "GPG_TTY" = "$(tty)";
        };

        programs.git = {
          enable = true;
          settings = {
            user.name = userFullName;
            user.email = userEmail;
            user.signingkey = lib.mkIf hasGpgKey gpgKeyId;
            commit.gpgsign = hasGpgKey;
            init.defaultBranch = "main";
          };
          signing.format = "openpgp";
        };

        programs.gpg = {
          enable = true;
          settings = {
            personal-cipher-preferences = "AES256 AES192 AES";
            personal-digest-preferences = "SHA512 SHA384 SHA256";
            personal-compress-preferences = "ZLIB BZIP2 ZIP Uncompressed";
            default-preference-list = "SHA512 SHA384 SHA256 AES256 AES192 AES ZLIB BZIP2 ZIP Uncompressed";
            cert-digest-algo = "SHA512";
            s2k-digest-algo = "SHA512";
            s2k-cipher-algo = "AES256";
            charset = "utf-8";
            no-comments = true;
            no-emit-version = true;
            no-greeting = true;
            keyid-format = "0xlong";
            list-options = "show-uid-validity";
            verify-options = "show-uid-validity";
            with-fingerprint = true;
            require-cross-certification = true;
            require-secmem = true;
            no-symkey-cache = true;
            armor = true;
            use-agent = true;
            throw-keyids = true;
          };
        };

        services.gpg-agent = {
          enable = true;
          defaultCacheTtl = 28800;
          maxCacheTtl = 86400;
          pinentry.package =
            if pkgs.stdenv.hostPlatform.isDarwin then pkgs.pinentry_mac else pkgs.pinentry-curses;
        };

        # Upstream gnupg can't receive launchd-passed sockets, so the HM launchd
        # agent dies with "file descriptor 3 must be valid in --supervised mode"
        # and KeepAlive restarts it every 10s forever. gpg autostarts its own
        # agent on ~/.gnupg/S.gpg-agent anyway, so drop the broken service.
        launchd.agents.gpg-agent.enable = lib.mkForce false;

        programs.mise = {
          enable = true;
          enableFishIntegration = true;
          enableBashIntegration = true;
          enableZshIntegration = true;
        };

        home.packages = with pkgs; [
          agent-browser
          bat
          llm.codex
          coreutils
          # GNU sed: agents write `sed -i` GNU-style, and macOS's /usr/bin/sed is BSD.
          gnused
          cue
          curl
          fd
          flyctl
          github-cli
          # Renders markdown in the pi subagent popup (falls back without it).
          glow
          gnupg
          gnutls
          # Go toolchain. nixpkgs' default go lags behind; some projects need 1.27.
          go_1_27
          buf
          delve
          go-tools # staticcheck
          gopls
          gotestsum
          gotools # goimports, gorename, callgraph, ...
          protobuf # protoc
          protoc-gen-go
          protoc-gen-go-grpc
          htop
          llm.hunk
          jq
          ketch
          lazygit
          mkcert
          neovim
          nodejs
          oras
          pass
          ripgrep
          rlwrap
          slides
          stow
          tmux
          # uvx runs Python MCP servers (pi.nix) by a stable, non-mise path.
          uv
          yazi
          yq-go
        ];

        # `go install` targets land here.
        home.sessionPath = [ "$HOME/go/bin" ];
      };

    homeManager.devWork =
      { config, pkgs, ... }:
      let
        gnupgHome = config.programs.gpg.homedir;
      in
      {
        # Temporary: diagnose what resets the YubiKey (and drops the cached
        # PIN) when agents sign commits. Remove once found.
        programs.gpg.scdaemonSettings = {
          log-file = "${gnupgHome}/scdaemon.log";
          debug-level = "basic";
        };
        services.gpg-agent = {
          verbose = true;
          extraConfig = ''
            log-file ${gnupgHome}/gpg-agent.log
          '';
        };

        home.packages = [
          # incident.io CLI; not in nixpkgs.
          inputs.self.packages.${pkgs.stdenv.hostPlatform.system}.inc
        ];

        # Self-updating installers (axel) land here.
        home.sessionPath = [ "$HOME/.local/bin" ];
      };
  };
}
