{
  flake.modules = {
    # `babysitter` on the Mac: pr-babysitter's CLI, run on the agents workstation, where its daemon and store live
    # (sandbox-of-power/tom.george/pr-babysitter). Needs `ssh agents` to work (~/.ssh/config includes cg work's hosts).
    homeManager.babysitterClient =
      { pkgs, ... }:
      {
        home.packages = [
          (pkgs.writeShellScriptBin "babysitter" ''
            set -euo pipefail
            # Quoted for the remote bash, so arguments with spaces (a deny reason) arrive whole.
            args=$(printf '%q ' "$@")
            # A terminal only when there is one here: `login` needs it, `slack set < file` needs stdin passed through.
            tty=()
            if [ -t 0 ] && [ -t 1 ]; then tty=(-t); fi
            exec ssh "''${tty[@]}" -o LogLevel=ERROR agents \
              "cd ~/git/sandbox-of-power/tom.george/pr-babysitter && PATH=\$HOME/.nix-profile/bin:\$PATH exec node src/cli.ts $args"
          '')
        ];
      };
  };
}
