{ inputs, ... }:

{
  flake.modules.darwin."Toms-Work-MacBook-Pro" =
    { pkgs, ... }:
    {
      imports = with inputs.self.modules.darwin; [
        home-manager
        nix-homebrew
        tom-work
        apps
        work-apps
        desktop
        spaceman
        fish
        fonts
        shellTools
        qemu
        krunkit-firmware
      ];

      home-manager.users."tom.george" = {
        home.packages = [
          pkgs.google-cloud-sdk
          (pkgs.writeShellScriptBin "docker-credential-cgrdev" ''
            CHAINCTL_CONFIG="$HOME/.config/chainctl/devenv.yaml" exec docker-credential-cgr "$@"
          '')
        ];
        programs.fish.shellAliases = {
          chaindev = "CHAINCTL_CONFIG=$HOME/.config/chainctl/devenv.yaml chainctl";
        };
      };

      networking.hostName = "Toms-Work-MacBook-Pro";

      # No SketchyBar anymore, so show the menu bar again; nix-darwin doesn't
      # undo a setting just because it's no longer set.
      system.defaults.NSGlobalDomain._HIHideMenuBar = false;
    };
}
