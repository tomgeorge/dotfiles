#!/usr/bin/env bash
# Point pi-roam.nix at a Pi Roam release (default: npm's latest) and refresh its
# hashes. Then build it: `nix build ./nix#pi-roam`.
#
# Usage: nix/pkgs/update-pi-roam.sh [version]
set -Eeuo pipefail

here=$(cd "$(dirname "$0")" && pwd)
pkg="$here/pi-roam.nix"

for tool in curl jq sed nix; do
  command -v "$tool" >/dev/null || { echo "error: $tool not found" >&2; exit 1; }
done

registry=https://registry.npmjs.org/@earendil-works
manifest=$(curl -fsSL "$registry/pi-roam/${1:-latest}")
version=$(jq -r .version <<<"$manifest")
node=$(jq -r .engines.node <<<"$manifest")

prefetch() { nix store prefetch-file --json "$@" | jq -r .hash; }
src=$(prefetch --unpack "https://github.com/earendil-works/pi/archive/refs/tags/v$version.tar.gz")
ai=$(prefetch "$registry/pi-ai/-/pi-ai-$version.tgz")
env=$(prefetch "$registry/pi-env/-/pi-env-$version.tgz")

lock=$(mktemp)
trap 'rm -f "$lock"' EXIT
curl -fsSL "https://raw.githubusercontent.com/earendil-works/pi/v$version/package-lock.json" -o "$lock"
deps=$(nix run --inputs-from "$here/.." nixpkgs#prefetch-npm-deps -- "$lock" 2>/dev/null)

for v in "$version" "$src" "$ai" "$env" "$deps"; do
  [ -n "$v" ] && [ "$v" != null ] || { echo "error: incomplete release $version" >&2; exit 1; }
done

# Each hash is the first one after the line that names its source.
sed -i.bak \
  -e "s|^  version = \".*\";|  version = \"$version\";|" \
  -e "s|^  npmDepsHash = \".*\";|  npmDepsHash = \"$deps\";|" \
  -e "/^  src = /,/hash = /s|hash = \".*\";|hash = \"$src\";|" \
  -e "/^  piAi = /,/hash = /s|hash = \".*\";|hash = \"$ai\";|" \
  -e "/^  piEnv = /,/hash = /s|hash = \".*\";|hash = \"$env\";|" \
  "$pkg"
rm -f "$pkg.bak"
echo "pi-roam.nix now at $version (needs Node $node)"
