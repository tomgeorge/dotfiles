{
  flake.modules = {
    # The unblok workstation: only what unblok shells out to. pi comes from hm.pi.
    homeManager.unblok =
      { config, pkgs, ... }:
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
          (pkgs.callPackage ../../pkgs/linear-cli.nix { })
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
            ExecStart = toString (
              pkgs.writeShellScript "unblok-go-cache-trim" ''
                set -eu
                min_free_kb=$((25 * 1024 * 1024))
                free_kb=$(${pkgs.coreutils}/bin/df --output=avail -k "$HOME" | ${pkgs.coreutils}/bin/tail -n 1 | ${pkgs.coreutils}/bin/tr -d ' ')
                if [ "$free_kb" -ge "$min_free_kb" ]; then
                  echo "$((free_kb / 1024 / 1024))G free; keeping the Go build cache"
                  exit 0
                fi
                cache="''${GOCACHE:-$HOME/.cache/go-build}"
                [ -d "$cache" ] || { echo "no Go build cache at $cache"; exit 0; }
                echo "$((free_kb / 1024 / 1024))G free; removing $cache ($(${pkgs.coreutils}/bin/du -sh "$cache" | ${pkgs.coreutils}/bin/cut -f1))"
                ${pkgs.coreutils}/bin/rm -rf "$cache"
              ''
            );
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
