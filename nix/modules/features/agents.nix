{
  flake.modules = {
    # The agents workstation: always-on agents that work for me, starting with
    # pr-babysitter (sandbox-of-power/tom.george/pr-babysitter).
    homeManager.agents =
      {
        config,
        lib,
        pkgs,
        ...
      }:
      let
        babysitter = "${config.home.homeDirectory}/git/sandbox-of-power/tom.george/pr-babysitter";
        link = path: config.lib.file.mkOutOfStoreSymlink "${babysitter}/${path}";
      in
      {
        # No signing yet: the babysitter only reads. Its own commits get an SSH
        # signing key when it starts pushing.
        programs.git = {
          enable = true;
          settings = {
            user.name = config.user.userFullName;
            user.email = config.user.userEmail;
            init.defaultBranch = "main";
            # What `gh auth setup-git` writes; it can't here, because
            # home-manager owns the git config.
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
          pkgs.jq
          # The babysitter runs its TypeScript directly, which needs Node 22.19+.
          pkgs.nodejs_latest
        ];

        home.sessionPath = [ "$HOME/.local/bin" ];

        # The babysitter's systemd user units live in its repo, so they change
        # with the code; link them in and enable them. Linked out of the store,
        # so a `git pull` on the clone is enough to change them.
        xdg.configFile = {
          "systemd/user/pr-babysitter.service".source = link "deploy/pr-babysitter.service";
          "systemd/user/pr-babysitter-notices.service".source = link "deploy/pr-babysitter-notices.service";
          "systemd/user/default.target.wants/pr-babysitter.service".source =
            link "deploy/pr-babysitter.service";
          "systemd/user/default.target.wants/pr-babysitter-notices.service".source =
            link "deploy/pr-babysitter-notices.service";
          "systemd/user/pr-babysitter-web.service".source = link "deploy/pr-babysitter-web.service";
          "systemd/user/default.target.wants/pr-babysitter-web.service".source =
            link "deploy/pr-babysitter-web.service";
        };

        # Pick up changed units on `home-manager switch`. Starting them is left to
        # boot or `systemctl --user start`, since the clone may not exist yet.
        # pet-startup.sh's first activation runs with no user manager, so the
        # reload can't work there; boot loads the units anyway.
        home.activation.reloadUserUnits = lib.hm.dag.entryAfter [ "linkGeneration" ] ''
          runtime="/run/user/$(id -u)"
          if [ -S "$runtime/systemd/private" ]; then
            run env XDG_RUNTIME_DIR="$runtime" ${pkgs.systemd}/bin/systemctl --user daemon-reload
          fi
        '';
      };
  };
}
