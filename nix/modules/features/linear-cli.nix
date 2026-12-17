{ inputs, ... }:

{
  flake.modules = {
    # The `linear` CLI on the Linux workstations; the Mac gets it from Homebrew
    # (work-apps.nix). Do not enable on NixOS: pkgs/linear-cli.nix is unpatched
    # (Deno trailer breaks under patchelf) and relies on the host dynamic linker.
    homeManager.linearCli =
      { pkgs, ... }:
      {
        home.packages = [
          inputs.self.packages.${pkgs.stdenv.hostPlatform.system}.linear-cli
        ];
      };
  };
}
