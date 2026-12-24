{ inputs, ... }:

{
  flake.modules.darwin.dinky =
    { pkgs, ... }:
    {
      imports = [ inputs.self.modules.darwin.codesign ];

      environment.systemPackages = [
        # Lands in /Applications/Nix Apps; dinky adds itself as a login item on first run.
        inputs.self.packages.${pkgs.stdenv.hostPlatform.system}.dinky
      ];
      # A window manager needs Accessibility; a stable signature keeps the
      # grant across rebuilds.
      codesign.apps = [ "dinky.app" ];

      # Settings dinky relies on (`dinky doctor` checks them). Keep Space order
      # fixed so workspace numbers hold, and let Cmd-Tab and Dock clicks use
      # dinky's fast Space switch instead of the slide.
      system.defaults.dock.mru-spaces = false;
      system.defaults.CustomUserPreferences."com.apple.dock".workspaces-auto-swoosh = false;

      # Reads ~/.config/sketchybar, linked from dotfiles by link.sh; its items are
      # driven by dinky's hooks.
      services.sketchybar.enable = true;
      # SketchyBar takes the menu bar's place.
      system.defaults.NSGlobalDomain._HIHideMenuBar = true;
    };
}
