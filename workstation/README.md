# Cloud workstations

Three Chainguard cloud workstations (`cg work` nodes in the `chainguard-workstations`
project) run Chainguard OS with a Nix-managed home:

| Node | Kind | Size | Home config | Rex host on the Mac | For |
| --- | --- | --- | --- | --- | --- |
| `work-amd64` | pet | `standard` (8 vCPU, 32G) | `homeConfigurations.work-amd64` | `workstation` | general work, long-running agents |
| `unblok` | custom node | `standard` | `homeConfigurations.unblok` | `unblok` | unblok only: git, gh, linear-cli, pi, Rex |
| `agents` | custom node | `n2-standard-16` | `homeConfigurations.agents` | `Gremlin Lab` | always-on agents: gremlin-lab, pi, Claude Code, Rex |

Both live 120 days. A node's root disk is rebuilt on every start; only `/home`
survives.

Each node's Rex server is a home-manager user service (`hm.rexServer`) with
its own tailnet node, `https://<instance>-rex.tailbbeaa.ts.net`, which is the
URL the Mac's host uses. Manage it with `systemctl --user` and
`rex server status`.

## What runs at boot

GCE runs [`pet-startup.sh`](pet-startup.sh) as root on every boot, from the
instance's `startup-script` metadata. It rebuilds what the root disk loses:

1. It waits for `/home` and for OS Login, then copies the OS Login user into
   `/etc/passwd`, because Nix-built programs can't use OS Login's NSS module.
2. It bind-mounts the Nix store from `/home/.nix` at `/nix`, installing Nix
   the first time, and restores the daemon, build users, and `nix.conf`.
3. On a fresh home disk, it activates the home-manager configuration named
   after the node (`<account>-cgw-<node>` → `#<node>`), from
   `~/git/dotfiles/nix` when that clone exists, or else from GitHub.
4. It turns on linger for the user, so systemd user units from the home
   configuration, including Rex's server, start at boot.

A node runs the script from its `startup-script` metadata, which `cg work`
sets only at create time. After changing the script, update the metadata of
nodes that won't be recreated:

```sh
i=thomas-george-cgw-<node> p=chainguard-workstations
# Nodes live in different zones.
zone=$(gcloud compute instances list --project $p --filter="name=$i" --format='value(zone)')
gcloud compute instances add-metadata $i --zone $zone --project $p \
  --metadata-from-file startup-script=workstation/pet-startup.sh
```

Read its log with `sudo journalctl -u google-startup-scripts -b`.

## Common tasks

This `cg` build still defaults to the legacy interface, so set `CG_WORK_UX=2`
for every command below.

**Recreate a node.** This picks up the newest image and reruns the script:

```sh
cg work stop work-amd64 && cg work start work-amd64
cg work stop unblok && cg work cstart unblok --size=standard --lifetime=0 \
  --home=attach:thomas-george-cgw-unblok-home --script ~/git/dotfiles/workstation/pet-startup.sh
cg work stop agents && cg work cstart agents -t n2-standard-16 --lifetime=0 \
  --home=attach:thomas-george-cgw-agents-home --script ~/git/dotfiles/workstation/pet-startup.sh
```

The pet's size, lifetime, and script come from `[pets]` in
`~/.config/cgw/config.toml`.

**Change a home configuration.** Edit the modules under `nix/modules/`, pull on
the node, then run on the node:

```sh
home-manager switch --flake ~/git/dotfiles/nix#$(hostname | sed 's/.*-cgw-//')
```

The script activates home-manager only on a fresh home disk, so a recreate
doesn't apply config changes.

**Bump Rex.** Rex comes from the `rex` flake input (snapshot channel), shared
with meerkat. Run `nix flake update rex` in `nix/`, then switch the nodes. A
switch doesn't restart the running server; it picks up the new binary at the
next `systemctl --user restart rex`, crash restart, or recreate, and a
restart ends every session's running commands. A server that doesn't match the
Mac app's version can refuse the app's connections, so restart `work-amd64`
first and check from the Mac:

```sh
rex --timeout 30s hosts check
rex -S workstation new check && rex -S workstation kill check
```

**Restart unblok.** A Rex server restart restores sessions as plain shells
without rerunning their commands. After a restart or a recreate, open the
`unblok` tab on the `unblok` host and run `exec unblok run`.

## First-time steps that need you

- **Tailscale sign-in.** A node with a new name needs one sign-in. `cg work`
  prints the URL. Tailscale state is kept in `/home/.state/<instance>`, so a
  recreate of the same node needs no new sign-in.
- **Rex's tailnet sign-in.** Rex's own node signs in separately, once:
  `rex server status` on the node prints the link. Its identity lives in
  `~/.local/state/rex`, so recreates keep it. Then point the Mac app's host at
  `https://<instance>-rex.tailbbeaa.ts.net` in Settings → Remote Hosts; the
  app overwrites host edits made with `rex hosts`.
- **Logins on `unblok`.** Run `gh auth login`, `claude`, and `pi` (then `/login`) once. Git's
  credential helper comes from the home config, so skip `gh auth setup-git`,
  which fails because home-manager owns `~/.config/git/config`.

## Gotchas

- ssh shells on a node have no `XDG_RUNTIME_DIR`, so `rex` there can't find
  the server. Run `export XDG_RUNTIME_DIR=/run/user/$(id -u)` first. Shells
  inside Rex get it from the user manager.
- On the Mac, macOS caches a failed lookup of a new node's MagicDNS name for a
  few minutes. If `rex -S` says "no such host" right after a sign-in, wait a
  couple of minutes before you query again.
- `~/.ssh/config` doesn't include `~/.ssh/config.d/cgw.conf`. Either add
  `Include ~/.ssh/config.d/cgw.conf`, or use `ssh` over Tailscale:
  `ssh thomas_george_chainguard_dev@thomas-george-cgw-<node>.tailbbeaa.ts.net`.
