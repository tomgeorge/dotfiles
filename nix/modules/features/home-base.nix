{
  flake.modules = {
    homeManager.base =
      {
        config,
        lib,
        pkgs,
        # Set only when home-manager runs inside nix-darwin or NixOS.
        osConfig ? null,
        ...
      }:
      let
        inherit (config.user) username;
      in
      {
        # Standalone home-manager is the cloud workstations: a script, not a
        # fish alias, so it works from bash and non-interactive shells too.
        # Same flake choice as workstation/pet-startup.sh; the config is named
        # after the node, the part of the hostname after -cgw-.
        home.packages = lib.optional (osConfig == null) (
          pkgs.writeShellApplication {
            name = "rebuild";
            runtimeInputs = [ pkgs.hostname ];
            text = ''
              flake="github:tomgeorge/dotfiles?dir=nix"
              [ -f "$HOME/git/dotfiles/nix/flake.nix" ] && flake="$HOME/git/dotfiles/nix"
              node=$(hostname)
              exec home-manager switch --flake "$flake#''${node#*-cgw-}" "$@"
            '';
          }
        );

        home = {
          inherit username;
          homeDirectory =
            if pkgs.stdenv.hostPlatform.isDarwin then "/Users/${username}" else "/home/${username}";
          stateVersion = "25.05";
        };

        # Per-machine variables kept out of this repo, such as work cloud settings.
        home.sessionVariablesExtra = ''
          if [ -f "$HOME/.config/local.env" ]; then . "$HOME/.config/local.env"; fi
        '';

        programs.home-manager.enable = true;
      };
  };
}
