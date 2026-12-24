{
  inputs,
  ...
}:

{
  flake.modules = {
    # The window manager comes from the host: darwin.dinky or darwin.spaceman.
    darwin.desktop =
      { ... }:
      {
        homebrew.casks = [
        ];
      };

    nixos.desktop = {
      services.displayManager.ly.enable = true;
      programs.firefox.enable = true;
    };

    homeManager.desktop = {
      imports = with inputs.self.modules.homeManager; [
        noctalia
      ];

      programs.bash = {
        enable = true;
      };

      programs.noctalia = {
        enable = true;
      };
      programs.vicinae.enable = true;
      programs.waybar.enable = true;

      wayland.windowManager.hyprland.extraConfig = ''
        exec-once = vicinae server
        bind = $mod, Space, exec, vicinae toggle
      '';
    };
  };
}
