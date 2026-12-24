{
  lib,
  rustPlatform,
  fetchFromGitHub,
  fetchzip,
}:

let
  # Only for its compiled icon: building AppIcon.icon needs Xcode's actool,
  # which ships with full Xcode only, and nixpkgs' darwin.xcode is a manual
  # Apple-login download (requireFile). Upstream publishes a GitHub release for
  # just some tags, so this follows the latest release, not `version`.
  # shortcut: the icon can lag a redesign until upstream's next release; build
  # it with actool if Xcode ever lands on this machine anyway.
  iconRelease = "0.3.8";
  icons = fetchzip {
    url = "https://github.com/anomalyco/spaceman/releases/download/v${iconRelease}/Spaceman-${iconRelease}-macos-arm64.zip";
    hash = "sha256-p3ML5f2mQZ7EjOiLcYObvGfPJfETNxUI0Ol7mrBnPX8=";
  };
in
rustPlatform.buildRustPackage (finalAttrs: {
  pname = "spaceman";
  version = "0.3.11";

  src = fetchFromGitHub {
    owner = "anomalyco";
    repo = "spaceman";
    tag = "v${finalAttrs.version}";
    hash = "sha256-aTNe6Zc/PeKbRiYz/R498m6SQRTM5td6eBVyTg06GYY=";
  };

  cargoHash = "sha256-yhRltfD9Xv352jyGtTNaGdu8AHBAqEPOoW7asI+EpOU=";

  # rune-text embeds fonts from the rune crate by a repo-relative path
  # (../../../rune/assets), which vendoring one directory per crate breaks.
  postPatch = ''
    ln -s rune-0.0.1 "$cargoDepsCopy/source-git-0/rune"
  '';

  # The app bundle runs spaceman-agent (the menu bar and setup UI) and ships the
  # spaceman CLI beside it, as scripts/build-app.sh does.
  cargoBuildFlags = [
    "--workspace"
    "--bins"
    # Upstream pins Rust 1.100; nixpkgs is behind.
    # shortcut: drop once nixpkgs' rustc reaches the crate's rust-version.
    "--ignore-rust-version"
  ];

  # The tests drive live Accessibility windows.
  doCheck = false;

  # Source builds leave the updater off (src/updater.rs), so Info.plist's
  # Sparkle keys are inert.
  postInstall = ''
    app=$out/Applications/Spaceman.app
    install -Dm755 $out/bin/spaceman-agent $app/Contents/MacOS/spaceman-agent
    install -Dm755 $out/bin/spaceman $app/Contents/MacOS/spaceman
    install -Dm644 app/Info.plist $app/Contents/Info.plist
    install -Dm644 -t $app/Contents/Resources \
      ${icons}/Contents/Resources/{AppIcon.icns,Assets.car}
    rm $out/bin/spaceman-agent
    ln -sf $app/Contents/MacOS/spaceman $out/bin/spaceman
  '';

  meta = {
    description = "macOS tiling window manager with stable logical windows";
    homepage = "https://github.com/anomalyco/spaceman";
    license = lib.licenses.mit;
    platforms = [ "aarch64-darwin" ];
    mainProgram = "spaceman";
  };
})
