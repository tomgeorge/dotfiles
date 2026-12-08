{ inputs, ... }:

let
  runtimeDir = "/run/rex";
in
{
  flake.modules = {
    # The Rex CLI for the cloud workstations. Add rexServer to run the server
    # from home-manager, or rexSystemUnit while pet-startup.sh still runs it.
    # NixOS hosts use nixos.rex below instead. On the Mac, the app ships its own rex.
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

    # Workstations whose server pet-startup.sh still runs as a system service,
    # with its sockets in /run/rex, not in the logind-managed /run/user/<uid>.
    homeManager.rexSystemUnit = {
      home.sessionVariables.REX_RUNTIME_DIR = runtimeDir;
    };

    # Workstations whose server runs from home-manager as a lingering user
    # service; pet-startup.sh then skips its system unit. Set
    # services.rex.tailscale.hostname per node.
    homeManager.rexServer =
      { config, ... }:
      let
        home = config.home.homeDirectory;
      in
      {
        programs.rex.config = ../../../rex/init.lua;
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
