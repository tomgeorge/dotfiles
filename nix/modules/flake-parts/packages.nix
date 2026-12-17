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
      }
      // lib.optionalAttrs pkgs.stdenv.hostPlatform.isDarwin {
        dinky = pkgs.callPackage ../../pkgs/dinky.nix { };
        terminal-browser = pkgs.callPackage ../../pkgs/terminal-browser.nix { };
      }
      // lib.optionalAttrs (system == "x86_64-linux") {
        linear-cli = pkgs.callPackage ../../pkgs/linear-cli.nix { };
      };
    };
}
