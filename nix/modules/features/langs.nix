{ inputs, ... }:

{
  flake.modules = {
    homeManager.langs =
      { pkgs, ... }:
      let
        # Pinned until newer nixpkgs builds babashka again (see flake.nix).
        bb = inputs.nixpkgs-babashka.legacyPackages.${pkgs.stdenv.hostPlatform.system};
      in
      {
        home.packages = with pkgs; [
          apko
          bb.babashka
          # balena-cli # ld64 fortify hardening crash; re-enable once nixos/nixpkgs#536365 reaches nixpkgs-unstable
          cmake
          cosign
          beamPackages.erlang
          gettext
          maelstrom-clj
          melange
          bb.neil
          ninja
          sqlc
          templ
          terraform-ls
        ];
      };
  };
}
