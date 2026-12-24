#!/usr/bin/env bash
# Point spaceman.nix at the latest tag (or the given version), and its icon at
# the latest published GitHub release; refresh the hashes and build it to prove
# the result (including that the rune font symlink still holds).
#
# Usage: nix/pkgs/update-spaceman.sh [version]
set -Eeuo pipefail

owner=anomalyco
repo=spaceman

here=$(cd "$(dirname "$0")" && pwd)
pkg="$here/spaceman.nix"
flake_dir=$(cd "$here/.." && pwd) # nix/, whose flake.lock pins the nixpkgs we deploy with

for tool in git nix jq curl; do
  command -v "$tool" >/dev/null || { echo "error: $tool not found" >&2; exit 1; }
done

remote="https://github.com/$owner/$repo"
version=${1:-$(git ls-remote --tags --refs --sort=-v:refname "$remote" 'v*' | head -n1 | sed 's|.*refs/tags/v||')}
[ -n "$version" ] || { echo "error: no release tags on $owner/$repo" >&2; exit 1; }

current=$(sed -n 's/^  version = "\(.*\)";/\1/p' "$pkg")
if [ "$version" = "$current" ]; then
  echo "spaceman.nix already at $version"
  exit 0
fi
echo "updating $current -> $version"

prefetch=$(nix flake prefetch --json "github:$owner/$repo/v$version")
src_hash=$(jq -r .hash <<<"$prefetch")
store_path=$(jq -r .storePath <<<"$prefetch")
# Upstream publishes a GitHub release for just some tags; /releases/latest
# redirects to the newest one.
icon_release=$(curl -fsSIo /dev/null -w '%{redirect_url}' "$remote/releases/latest" | sed 's|.*/tag/v||')
[ -n "$icon_release" ] || { echo "error: no published release on $owner/$repo" >&2; exit 1; }
zip_hash=$(nix flake prefetch --json "$remote/releases/download/v$icon_release/Spaceman-$icon_release-macos-arm64.zip" | jq -r .hash)

build() {
  nix build --no-link --print-out-paths --impure --expr "
    let
      flake = builtins.getFlake \"path:$flake_dir\";
      pkgs = import flake.inputs.nixpkgs { system = builtins.currentSystem; };
    in pkgs.callPackage $pkg { }"
}

backup=$(mktemp)
cp "$pkg" "$backup"
restore() { cp "$backup" "$pkg"; echo "error: restored the original spaceman.nix" >&2; }
trap 'rm -f "$backup"' EXIT
trap 'restore' ERR

# Rewrite via a temp file: `sed -i` differs between macOS and Linux. The cargo
# hash starts empty so the first build reports the real one.
rewrite() {
  local tmp
  tmp=$(mktemp)
  sed \
    -e "s|^\(  version = \)\".*\";|\1\"$version\";|" \
    -e "/^  src = fetchFromGitHub/,/};/s|^\(    hash = \)\".*\";|\1\"$src_hash\";|" \
    -e "s|^\(  iconRelease = \)\".*\";|\1\"$icon_release\";|" \
    -e "/^  icons = fetchzip/,/};/s|^\(    hash = \)\".*\";|\1\"$zip_hash\";|" \
    -e "s|^\(  cargoHash = \)\".*\";|\1\"$1\";|" \
    "$pkg" >"$tmp"
  mv "$tmp" "$pkg"
}

rewrite ""
echo "computing cargoHash..."
cargo_hash=$(build 2>&1 | sed -n 's/^ *got: *\(sha256-.*\)$/\1/p' | head -n1 || true)
[ -n "$cargo_hash" ] || { echo "error: no cargoHash in the build output" >&2; false; }
rewrite "$cargo_hash"

echo "building spaceman $version..."
build
trap - ERR

# The --ignore-rust-version shortcut can go once nixpkgs catches up.
want=$(sed -n 's/^rust-version = "\(.*\)"/\1/p' "$store_path/Cargo.toml")
have=$(nix eval --raw --impure --expr "(import (builtins.getFlake \"path:$flake_dir\").inputs.nixpkgs { }).rustc.version")
if [ "$(printf '%s\n' "$want" "$have" | sort -V | head -n1)" = "$want" ]; then
  echo "note: nixpkgs rustc $have meets rust-version $want; drop --ignore-rust-version"
fi

echo "spaceman.nix -> $version (icon from $icon_release); review with: git diff ${pkg#"$PWD/"}"
