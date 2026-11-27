{ inputs, ... }:

{
  flake.modules.darwin."Toms-MacBook-Pro" = {
    imports = with inputs.self.modules.darwin; [
      home-manager
      nix-homebrew
      tom
      apps
      desktop
      fish
      fonts
      shellTools
    ];

    networking.hostName = "Toms-MacBook-Pro";

    # Personal tailnet only; the work machine stays off it.
    homebrew.casks = [ "tailscale-app" ];
  };
}
