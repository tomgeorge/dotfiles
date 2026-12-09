{ inputs, ... }:

{
  flake.modules = {
    homeManager.apps =
      { pkgs, lib, ... }:
      {
        # hey's skill comes from the same pinned source as the CLI, so the two
        # update together with `nix flake update hey-cli`. It carries no
        # .managed-by-hey-cli marker, so hey's own skill refresh leaves it alone.
        home.file.".claude/skills/hey".source = "${inputs.hey-cli}/skills/hey";
        home.file.".pi/agent/skills/hey".source = "${inputs.hey-cli}/skills/hey";
        home.packages = [
          inputs.hey-cli.packages.${pkgs.stdenv.hostPlatform.system}.default
        ]
        # Mac only for now: meerkat (NixOS) also imports this module.
        ++ lib.optionals pkgs.stdenv.hostPlatform.isDarwin [
          pkgs.google-chrome
          pkgs.slack
          # Temporarily disabled: the darwin spotify package fetches its DMG from
          # web.archive.org, which is currently rate-limiting (HTTP 429).
          # pkgs.spotify
        ];
      };

    darwin.apps =
      {
        pkgs,
        lib,
        config,
        ...
      }:
      {
        environment.systemPackages = with pkgs; [
          raycast
        ];

        homebrew.enable = true;
        # Declare each tap nix-homebrew pins once, by its short name (owner/repo
        # without "homebrew-"). Homebrew 6 enables HOMEBREW_REQUIRE_TAP_TRUST,
        # which refuses formulae from non-official taps unless marked trusted.
        homebrew.taps = map (
          tap:
          let
            name = lib.replaceStrings [ "/homebrew-" ] [ "/" ] tap;
          in
          {
            inherit name;
            trusted = !lib.hasPrefix "homebrew/" name;
          }
        ) (builtins.attrNames config.nix-homebrew.taps);
        homebrew.onActivation.cleanup = "uninstall";
        homebrew.casks = [
          "betterdisplay"
          "claude"
          "discord"
          "fantastical"
          "hey-desktop"
          "mozilla-vpn"
          "rectangle"
          "todoist-app"
          "tomobar"
          "visual-studio-code"
          "zoom"
        ];
      };
  };
}
