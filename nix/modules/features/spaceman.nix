{ inputs, ... }:

{
  flake.modules.darwin.spaceman =
    { pkgs, ... }:
    {
      imports = [ inputs.self.modules.darwin.codesign ];

      environment.systemPackages = [
        # Lands in /Applications/Nix Apps; turn on "Launch at login" in its setup tour.
        (pkgs.callPackage ../../pkgs/spaceman.nix { })
      ];
      # A window manager needs Accessibility; a stable signature keeps the
      # grant across rebuilds.
      codesign.apps = [ "Spaceman.app" ];
    };
}
