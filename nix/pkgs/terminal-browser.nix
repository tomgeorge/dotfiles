{
  lib,
  stdenvNoCC,
  fetchurl,
}:

let
  # Rewritten by update-terminal-browser.sh.
  version = "0.16.3";
  channel = "stable";
  hashes = {
    aarch64-darwin = "sha256-QuiUpBH1TKmlUjf2xlTJx6kPRZZv901NmzauDWCNvoc=";
    x86_64-darwin = "sha256-6Gcjj/PEcX6hKaKvmW37v40ng7tZPXJ3mxWP6saL+yQ=";
  };
  target =
    {
      aarch64-darwin = "darwin-arm64";
      x86_64-darwin = "darwin-x64";
    }
    .${stdenvNoCC.hostPlatform.system}
      or (throw "terminal-browser: no release for ${stdenvNoCC.hostPlatform.system}");
in
stdenvNoCC.mkDerivation {
  pname = "terminal-browser";
  inherit version;

  src = fetchurl {
    url = "https://terminal-browser.sh/install/dl/${channel}/v${version}/terminal-browser-${target}.tar.gz";
    hash = hashes.${stdenvNoCC.hostPlatform.system};
  };

  dontConfigure = true;
  dontBuild = true;
  # The bundled Electron app is Developer ID signed; stripping or patching any
  # of it would break the signature and macOS would refuse to run it.
  dontFixup = true;

  # Laid out as upstream's installer does. The launcher resolves its own
  # symlinks to find the rest of the release, so bin/ can point into it.
  installPhase = ''
    runHook preInstall
    # The tarball was made with macOS tar, so it carries AppleDouble ._* files.
    # Extracted as real files inside the .app, they break its code signature.
    find . -name '._*' -delete
    mkdir -p $out/share/terminal-browser $out/bin
    cp -R . $out/share/terminal-browser
    ln -s ../share/terminal-browser/bin/terminal-browser $out/bin/terminal-browser
    runHook postInstall
  '';

  meta = {
    description = "A real browser inside your terminal";
    homepage = "https://terminal-browser.com";
    license = lib.licenses.mit;
    platforms = lib.attrNames hashes;
    sourceProvenance = [ lib.sourceTypes.binaryNativeCode ];
    mainProgram = "terminal-browser";
  };
}
