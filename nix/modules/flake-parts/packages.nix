{ inputs, ... }:

{
  perSystem =
    {
      pkgs,
      lib,
      system,
      ...
    }:
    {
      packages = {
        inc = pkgs.callPackage ../../pkgs/inc.nix { };
        pi-roam = pkgs.callPackage ../../pkgs/pi-roam.nix {
          nodejs = inputs.nixpkgs-small.legacyPackages.${system}.nodejs_26;
        };
      }
      // lib.optionalAttrs pkgs.stdenv.hostPlatform.isDarwin {
        terminal-browser = pkgs.callPackage ../../pkgs/terminal-browser.nix { };
      }
      // lib.optionalAttrs (system == "x86_64-linux") {
        linear-cli = pkgs.callPackage ../../pkgs/linear-cli.nix { };
      };
    };
}
