{ inputs, ... }:

{
  flake.modules.nixos.meerkat =
    { lib, pkgs, ... }:
    {
      imports = [
        ./_hardware-configuration.nix
      ]
      ++ (with inputs.self.modules.nixos; [
        home-manager
        tom
        fish
        rex
        pi-roam
      ]);

      nixpkgs.config.allowUnfree = true;

      # No GPG key on meerkat, so don't sign commits.
      home-manager.users.tgeorge.programs.git.settings.commit.gpgsign = lib.mkForce false;
      # meerkat has the dotfiles checkout, so link pi's AGENTS.md, skills and extensions from it.
      home-manager.users.tgeorge.pi.liveLinks = true;

      boot.loader.systemd-boot.enable = true;
      boot.loader.efi.canTouchEfiVariables = true;

      networking.hostName = "meerkat";
      networking.networkmanager.enable = true;
      networking.wireless.enable = true;

      time.timeZone = "America/New_York";

      environment.systemPackages = with pkgs; [
        vim
        wget
        git
      ];

      nix.settings.experimental-features = [
        "nix-command"
        "flakes"
      ];

      services.openssh.enable = true;
      services.tailscale.enable = true;
      # Without resolved, tailscaled overwrites resolv.conf with MagicDNS alone
      # and nothing outside the tailnet resolves.
      services.resolved.enable = true;

      # Lets agents run nixos-rebuild over SSH, where there's no one to type a
      # password.
      security.sudo.wheelNeedsPassword = false;

      system.stateVersion = "25.11";
    };
}
