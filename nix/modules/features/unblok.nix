{
  flake.modules = {
    # The unblok workstation: only what unblok shells out to. pi comes from hm.pi.
    homeManager.unblok =
      {
        config,
        lib,
        pkgs,
        ...
      }:
      let
        goCacheTrim = pkgs.writeShellApplication {
          name = "unblok-go-cache-trim";
          runtimeInputs = [ pkgs.coreutils ];
          text = ''
            min_free_kb=$((25 * 1024 * 1024))
            free_kb=$(df --output=avail -k "$HOME" | tail -n 1 | tr -d ' ')
            if [ "$free_kb" -ge "$min_free_kb" ]; then
              echo "$((free_kb / 1024 / 1024))G free; keeping the Go build cache"
              exit 0
            fi
            cache="''${GOCACHE:-$HOME/.cache/go-build}"
            [ -d "$cache" ] || {
              echo "no Go build cache at $cache"
              exit 0
            }
            echo "$((free_kb / 1024 / 1024))G free; removing $cache ($(du -sh "$cache" | cut -f1))"
            rm -rf "$cache"
          '';
        };
      in
      {
        # No signing: there's no GPG key on that machine.
        programs.git = {
          enable = true;
          settings = {
            user.name = config.user.userFullName;
            user.email = config.user.userEmail;
            init.defaultBranch = "main";
            # What `gh auth setup-git` writes; it can't here, because
            # home-manager owns the git config. unblok clones over HTTPS.
            credential = {
              "https://github.com".helper = [
                ""
                "!${pkgs.gh}/bin/gh auth git-credential"
              ];
              "https://gist.github.com".helper = [
                ""
                "!${pkgs.gh}/bin/gh auth git-credential"
              ];
            };
          };
        };

        home.packages = [
          pkgs.gh
          # pi installs its settings.packages with npm; pi-anthropic-auth among
          # them keeps the review agents on the Anthropic subscription.
          pkgs.nodejs
        ];

        # unblok's install.sh links `unblok` here, and review agents run it from
        # login shells.
        home.sessionPath = [ "$HOME/.local/bin" ];

        # Review agents running `go test` in mono refill Go's build cache by tens
        # of gigabytes a day, and Go only trims entries unused for five days, so
        # /home fills and new review worktrees fail. Drop the cache when space
        # runs low; it rebuilds on demand. Deleting the directory is what
        # `go clean -cache` does, without pulling a Go toolchain into the store.
        systemd.user.services.unblok-go-cache-trim = {
          Unit.Description = "Drop Go's build cache when /home is low on space";
          Service = {
            Type = "oneshot";
            ExecStart = lib.getExe goCacheTrim;
          };
        };
        systemd.user.timers.unblok-go-cache-trim = {
          Unit.Description = "Check /home's free space for unblok every half hour";
          Timer = {
            OnBootSec = "5min";
            OnUnitActiveSec = "30min";
          };
          Install.WantedBy = [ "timers.target" ];
        };
      };
  };
}
