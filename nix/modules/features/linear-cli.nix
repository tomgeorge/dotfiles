{
  flake.modules = {
    # The `linear` CLI on the Linux workstations; the Mac gets it from Homebrew
    # (work-apps.nix).
    homeManager.linearCli =
      { pkgs, ... }:
      {
        home.packages = [ (pkgs.callPackage ../../pkgs/linear-cli.nix { }) ];
      };
  };
}
