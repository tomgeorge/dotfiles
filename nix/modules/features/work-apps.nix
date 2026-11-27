{
  flake.modules = {
    darwin.work-apps = {
      # Taps come from nix-homebrew's pinned list (apps.nix).
      homebrew.brews = [
        "chainctl"
        # schpet/linear-cli — the `linear` command-line tool (not in nixpkgs).
        "schpet/tap/linear"
      ];
      homebrew.casks = [
        "orbstack"
        "linear"
      ];
    };
  };
}
