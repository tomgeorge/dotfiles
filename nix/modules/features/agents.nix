{
  flake.modules = {
    # The agents workstation: always-on agents that work for me, such as
    # gremlin-lab (sandbox-of-power/tom.george/gremlin-lab).
    homeManager.agents =
      {
        config,
        pkgs,
        ...
      }:
      {
        # No signing yet: nothing commits from this box.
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
          # The agents run their TypeScript directly, which needs Node 22.19+.
          pkgs.nodejs_latest
        ];

        home.sessionPath = [ "$HOME/.local/bin" ];
      };
  };
}
