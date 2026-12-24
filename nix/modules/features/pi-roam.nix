{ inputs, ... }:

let
  # pi-roam's own default; its config could change it, so pin it on the command line.
  port = 8799;
in
{
  # NixOS hosts: an always-on Pi Roam server at the machine's tailnet HTTPS
  # name. It listens on localhost only: whoever signs in gets a shell here, so
  # don't bind it to the LAN or put it on Tailscale Funnel.
  #
  # To sign in, run `pi-roam` on the host and open the link it prints with
  # http://127.0.0.1:8799 changed to the https tailnet name.
  flake.modules.nixos.pi-roam =
    {
      config,
      lib,
      pkgs,
      ...
    }:
    let
      inherit (config.user) username;
      home = config.users.users.${username}.home;
      pi-roam = inputs.self.packages.${pkgs.stdenv.hostPlatform.system}.pi-roam;
      exe = lib.getExe pi-roam;
      host = "${config.networking.hostName}.taild72c95.ts.net";
    in
    {
      # Keep the server running while logged out.
      users.users.${username}.linger = true;

      home-manager.users.${username} = {
        home.packages = [ pi-roam ];

        # Roam refuses requests for host names it doesn't know; this allows ours.
        xdg.configFile."pi/server/default/plugins/tailnet-host".source = ./pi-roam-tailnet;

        # pi-roam's own background start, not `pi-roam server`: only under its
        # supervisor can the server restart itself (the Plugins page, a restore).
        systemd.user.services.pi-roam = {
          Unit = {
            Description = "Pi Roam server";
            # A switch run by one of Roam's own agents would otherwise kill that
            # agent. `systemctl --user restart pi-roam` picks up an update.
            X-SwitchMethod = "keep-old";
          };
          Service = {
            Type = "forking";
            ExecStart = "${exe} start --port ${toString port}";
            ExecStop = "${exe} stop --wait 30";
            # start prints a sign-in link, which doesn't belong in the journal.
            StandardOutput = "null";
            # Leave the terminals' holder processes, which outlive a restart.
            KillMode = "process";
            Restart = "on-failure";
            RestartSec = "5s";
            # What the server runs itself gets this PATH, not a login shell's.
            Environment = [
              "PATH=${home}/.local/bin:/etc/profiles/per-user/${username}/bin:/run/wrappers/bin:/run/current-system/sw/bin"
              "PI_ROAM_HOST=${host}"
            ];
          };
          Install.WantedBy = [ "default.target" ];
        };
      };

      # tailscaled keeps the serve config, but the node may not be signed in yet
      # when this starts, so retry until it takes. A simple service, not a
      # oneshot: a switch would wait for a oneshot to finish.
      systemd.services.pi-roam-tailscale-serve = lib.mkIf config.services.tailscale.enable {
        description = "Serve Pi Roam on this node's tailnet HTTPS name";
        wantedBy = [ "multi-user.target" ];
        after = [ "tailscaled.service" ];
        wants = [ "tailscaled.service" ];
        path = [ config.services.tailscale.package ];
        script = "until tailscale serve --bg --https=443 http://127.0.0.1:${toString port}; do sleep 30; done";
        serviceConfig = {
          Type = "simple";
          RemainAfterExit = true;
        };
      };
    };
}
