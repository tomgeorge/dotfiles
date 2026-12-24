{ inputs, ... }:

{
  flake.modules.darwin."Toms-MacBook-Pro" = {
    imports = with inputs.self.modules.darwin; [
      home-manager
      nix-homebrew
      tom
      apps
      desktop
      spaceman
      fish
      fonts
      shellTools
    ];

    networking.hostName = "Toms-MacBook-Pro";

    # Personal tailnet only; the work machine stays off it.
    homebrew.casks = [ "tailscale-app" ];

    # No SketchyBar here, so show the menu bar; nix-darwin doesn't undo a
    # setting just because it's no longer set.
    system.defaults.NSGlobalDomain._HIHideMenuBar = false;
  };
}
