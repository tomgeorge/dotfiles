{
  # Settings every Mac shares; mkDarwin (flake-parts/lib.nix) adds this to each host.
  flake.modules.darwin.common =
    { self, pkgs, ... }:
    {
      nixpkgs.config.allowUnfree = true;

      nix.settings.experimental-features = "nix-command flakes";

      environment.systemPackages = with pkgs; [
        openssl_4_1
      ];

      system.configurationRevision = self.rev or self.dirtyRev or null;
      system.stateVersion = 6;
    };
}
