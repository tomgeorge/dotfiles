{ inputs, ... }:

{
  flake.modules = {
    # Macs: Rex.app (installed from its DMG; nothing packages the app yet) runs
    # the server and ships its own rex, so Nix only writes the config.
    homeManager.rexApp = {
      imports = [ inputs.rex.homeManagerModules.default ];
      programs.rex = {
        enable = true;
        package = null;
        config = ../../../rex/init.lua;
      };
    };

    # The Rex CLI for the cloud workstations; rexServer runs their server.
    # NixOS hosts use nixos.rex below instead.
    homeManager.rex =
      { lib, ... }:
      {
        # Same locked Rex flake as nixos.rex; `nix flake update rex` bumps both.
        imports = [ inputs.rex.homeManagerModules.default ];
        programs.rex.enable = true;
        # ~/.ssh/config isn't managed by home-manager here either.
        programs.rex.sshGuard = false;

        # The variables below only reach shells that load home-manager's
        # session variables, which needs a managed shell config.
        programs.bash.enable = lib.mkDefault true;

        # A service runs the server, so the CLI must never start a second one
        # on the same state directory, as it would from an ssh shell without
        # XDG_RUNTIME_DIR.
        home.sessionVariables.REX_AUTOSTART = "0";
      };

    # The cloud workstations' server, a lingering user service (pet-startup.sh
    # turns on linger). Set services.rex.tailscale.hostname per node.
    homeManager.rexServer =
      { config, ... }:
      let
        home = config.home.homeDirectory;
      in
      {
        programs.rex.config = ../../../rex/init.lua;
        # ssh logins here get no logind session, so without this the CLI (and
        # systemctl --user) can't find the user manager's runtime dir.
        home.sessionVariablesExtra = ''
          export XDG_RUNTIME_DIR="''${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
          # Per-machine variables kept out of this repo, such as work cloud settings.
          if [ -f "$HOME/.config/local.env" ]; then . "$HOME/.config/local.env"; fi
        '';
        services.rex = {
          enable = true;
          # Rex's own tailnet node, for the Mac and phone apps. First start
          # prints a sign-in link in `rex server status`.
          tailscale.enable = true;
          # Programs the server runs itself, such as rex.exec in init.lua, get
          # this PATH rather than a login shell's.
          environment.PATH = "${home}/.local/bin:${home}/.nix-profile/bin:/nix/var/nix/profiles/default/bin:/usr/local/bin:/usr/bin:/bin";
        };
      };

    # NixOS hosts: Rex's own home-manager module runs a personal server as a
    # user service. Unlike a system service, a switch never restarts it (that
    # would end every session); run `systemctl --user restart rex` to pick up
    # an update.
    nixos.rex =
      { config, ... }:
      let
        inherit (config.user) username;
        home = config.users.users.${username}.home;
      in
      {
        # Keep the server running while logged out.
        users.users.${username}.linger = true;

        home-manager.users.${username}.imports = [
          inputs.rex.homeManagerModules.default
          {
            # ~/.ssh/config isn't managed by home-manager; `rex terminfo setup` adds the guard by hand.
            programs.rex.sshGuard = false;
            programs.rex.config = ../../../rex/init.lua;
            services.rex = {
              enable = true;
              # Rex's own tailnet node, for the Mac and phone apps. First start
              # prints a sign-in link in `rex server status`.
              tailscale = {
                enable = true;
                hostname = "${config.networking.hostName}-rex";
              };
              # Programs the server runs itself, such as rex.exec in init.lua, get
              # this PATH rather than a login shell's.
              environment.PATH = "${home}/.local/bin:/etc/profiles/per-user/${username}/bin:/run/wrappers/bin:/run/current-system/sw/bin";
            };
          }
        ];
      };
  };
}
