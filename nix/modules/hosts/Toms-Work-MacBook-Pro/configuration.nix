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
        dinky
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
    };
}
