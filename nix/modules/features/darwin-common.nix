{ inputs, ... }:

{
  # Settings every Mac shares; mkDarwin (flake-parts/lib.nix) adds this to each host.
  flake.modules.darwin.common =
    { pkgs, ... }:
    {
      nixpkgs.config.allowUnfree = true;

      nix.settings.experimental-features = [
        "nix-command"
        "flakes"
      ];

      environment.systemPackages = [ pkgs.openssl_4_1 ];

      system.configurationRevision = inputs.self.rev or inputs.self.dirtyRev or null;
      system.stateVersion = 6;
    };
}
