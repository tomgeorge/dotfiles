{
  flake.modules = {
    darwin.fish =
      { config, pkgs, ... }:
      {
        programs.fish.enable = true;

        environment.systemPackages = [ pkgs.fish ];
        environment.shells = [ pkgs.fish ];

        users.users.${config.user.username}.shell = pkgs.fish;

        homebrew.enableFishIntegration = true;
      };

    nixos.fish =
      { config, pkgs, ... }:
      {
        programs.fish.enable = true;

        users.users.${config.user.username}.shell = pkgs.fish;
      };

    homeManager.fish =
      {
        pkgs,
        # Set only when home-manager runs inside nix-darwin or NixOS.
        osConfig ? null,
        ...
      }:
      let
        flake = "$HOME/git/dotfiles/nix";
      in
      {
        home.shell.enableFishIntegration = true;

        programs.fish = {
          enable = true;
          shellAliases = {
            vi = "nvim";
            vim = "nvim";
            diff = "nvim -d";
            cd = "z";
            hmh = "man home-configuration.nix";
            ramdisk =
              if pkgs.stdenv.hostPlatform.isDarwin then
                "diskutil erasevolume HFS+ 'RAMDisk' $(hdiutil attach -nomount ram://2048)"
              else
                "echo 'not implemented'";
            # darwin-rebuild and nixos-rebuild pick the config by hostname.
            rebuild =
              if osConfig == null then
                # Standalone home-manager: the cloud workstations, whose
                # config is named after the node (see workstation/README.md).
                "home-manager switch --flake ${flake}#(hostname | string replace -r '.*-cgw-' '')"
              else if pkgs.stdenv.hostPlatform.isDarwin then
                "sudo darwin-rebuild switch --flake ${flake}"
              else
                "sudo nixos-rebuild switch --flake ${flake}";
          };
          interactiveShellInit = ''
            set -g fish_key_bindings fish_vi_key_bindings
            # Rex's CLI dir; see environment.interactiveShellInit in shell-tools.nix.
            if set -q REX_BIN_DIR
              fish_add_path --path --prepend --move $REX_BIN_DIR
            end
          '';
          plugins = [
            {
              name = "fzf.fish";
              src = pkgs.fetchFromGitHub {
                owner = "PatrickF1";
                repo = "fzf.fish";
                rev = "0069dbbe06cc05482bfb13063b4b4eac26318992";
                hash = "sha256-H7HgYT+okuVXo2SinrSs+hxAKCn4Q4su7oMbebKd/7s=";
              };
            }
          ];
        };
      };
  };
}
