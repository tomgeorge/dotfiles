{ inputs, ... }:

let
  runtimeDir = "/run/rex";
in
{
  flake.modules = {
    # The Rex server and CLI for Linux machines that the Mac's Rex app connects
    # to. On the Mac, the app ships its own rex.
    homeManager.rex =
      { lib, pkgs, ... }:
      {
        home.packages = [ (pkgs.callPackage ../../pkgs/rex.nix { }) ];

        # The variables below only reach shells that load home-manager's
        # session variables, which needs a managed shell config.
        programs.bash.enable = lib.mkDefault true;

        # The server runs as a system service (nixos.rex below, or
        # workstation/pet-startup.sh) with its sockets in /run/rex, not in the
        # logind-managed /run/user/<uid>. Point the CLI there, and never let it
        # start a second server.
        home.sessionVariables = {
          REX_RUNTIME_DIR = runtimeDir;
          REX_AUTOSTART = "0";
        };
      };

    # NixOS hosts: the same system service pet-startup.sh writes on the cloud
    # workstations, run as the host's user.
    nixos.rex =
      {
        config,
        lib,
        pkgs,
        ...
      }:
      let
        tailscale = config.services.tailscale.enable;
        inherit (config.user) username;
        home = config.users.users.${username}.home;
        rex = pkgs.callPackage ../../pkgs/rex.nix { };
      in
      {
        home-manager.users.${username}.imports = [ inputs.self.modules.homeManager.rex ];

        # Type, Delegate and friends follow the stock user unit that rex server
        # install writes.
        systemd.services.rex = {
          description = "Rex server for ${username}";
          wantedBy = [ "multi-user.target" ];
          after = [ "network-online.target" ];
          wants = [ "network-online.target" ];
          unitConfig.RequiresMountsFor = [
            "/nix"
            "/home"
          ];
          environment = {
            HOME = home;
            # Programs the server runs itself, such as rex.exec in init.lua, get
            # this PATH rather than a login shell's.
            PATH = lib.mkForce "${home}/.local/bin:/etc/profiles/per-user/${username}/bin:/run/wrappers/bin:/run/current-system/sw/bin";
            REX_RUNTIME_DIR = runtimeDir;
            REX_AUTOSTART = "0";
            REX_CGROUP_DELEGATED = "1";
          };
          serviceConfig = {
            Type = "notify";
            NotifyAccess = "main";
            User = username;
            WorkingDirectory = home;
            RuntimeDirectory = "rex";
            RuntimeDirectoryPreserve = "yes";
            ExecStart =
              "${rex}/bin/rex server run --log-format text --state-dir ${home}/.local/state/rex"
              # Tailscale serve proxies the tailnet HTTPS name to this socket.
              + lib.optionalString tailscale " --extra-listen tailnet-serve://${runtimeDir}/serve.sock";
            Restart = "on-failure";
            RestartSec = "5s";
            KillMode = "mixed";
            Delegate = "yes";
            DelegateSubgroup = "server";
          };
        };

        # tailscaled keeps the serve config, but the node may not be signed in
        # yet when this starts, so keep trying until it takes. A simple service,
        # not a oneshot: nixos-rebuild switch waits for oneshots to finish, and
        # this one can't until someone signs the node in.
        systemd.services.rex-tailscale-serve = lib.mkIf tailscale {
          description = "Serve Rex on this node's tailnet HTTPS name";
          wantedBy = [ "multi-user.target" ];
          after = [
            "tailscaled.service"
            "rex.service"
          ];
          wants = [
            "tailscaled.service"
            "rex.service"
          ];
          path = [ config.services.tailscale.package ];
          script = "until tailscale serve --bg --https=443 unix:${runtimeDir}/serve.sock; do sleep 30; done";
          serviceConfig = {
            Type = "simple";
            RemainAfterExit = true;
          };
        };
      };
  };
}
