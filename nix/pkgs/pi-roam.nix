{
  lib,
  buildNpmPackage,
  fetchFromGitHub,
  fetchurl,
  makeBinaryWrapper,
  # Roam refuses to start on anything older than its engines.node (26.15.1).
  nodejs,
}:

# Pi Roam's server and its `pi-roam` command, compiled from the tagged source by
# upstream's own release script. Neither nixpkgs nor upstream's flake packages
# it; both only have the pi CLI. update-pi-roam.sh bumps the version and hashes.
buildNpmPackage (finalAttrs: {
  pname = "pi-roam";
  version = "1.11.0";

  src = fetchFromGitHub {
    owner = "earendil-works";
    repo = "pi";
    tag = "v${finalAttrs.version}";
    hash = "sha256-mpYCgSricM4sIPjjlb88CszuQAwZXpFoWERLAKnA3MI=";
  };

  npmDepsHash = "sha256-ehyKZrAkc15DEhNZhLSx3PkvmBmXBFTxPlAeWEX9iX8=";

  # The model catalog is generated from the network and not in git, so take it
  # from the published package, as nixpkgs' pi-coding-agent does.
  piAi = fetchurl {
    url = "https://registry.npmjs.org/@earendil-works/pi-ai/-/pi-ai-${finalAttrs.version}.tgz";
    hash = "sha256-sczS9723h+2NfuclXnNUppH5oKYQit28ZjfvdRRT7gE=";
  };

  # Prebuilt, unlike the rest: the Rust pi-env daemons for all eight systems,
  # which Roam copies to the machines it reaches over SSH. The release script
  # refuses to run without every one of them.
  piEnv = fetchurl {
    url = "https://registry.npmjs.org/@earendil-works/pi-env/-/pi-env-${finalAttrs.version}.tgz";
    hash = "sha256-qCMTyYN2ATjYxrmuevTvcAkqSm2nc8jfjSueQBC8ZAA=";
  };

  inherit nodejs;
  nativeBuildInputs = [ makeBinaryWrapper ];

  # The release script's `npm pack` writes to npm's cache.
  makeCacheWritable = true;
  # Upstream's release runs no dependency's install scripts either.
  npmRebuildFlags = [ "--ignore-scripts" ];

  preConfigure = ''
    mkdir -p packages/ai/src/providers/data
    tar -xzf ${finalAttrs.piAi} -C packages/ai/src/providers/data \
      --strip-components=4 package/dist/providers/data
    tar -xzf ${finalAttrs.piEnv} -C packages/env --strip-components=1 package/bin
  '';

  # Packs Roam and its workspace packages, then installs them with `npm ci` from
  # a lock made out of the repository's, so npmDeps covers every download.
  buildPhase = ''
    runHook preBuild
    npm run release:roam:local -- --out "$NIX_BUILD_TOP/release" --skip-test
    runHook postBuild
  '';

  installPhase = ''
    runHook preInstall
    mkdir -p $out/lib/pi-roam
    cp -r "$NIX_BUILD_TOP/release/install/node_modules" $out/lib/pi-roam/
    makeWrapper ${lib.getExe nodejs} $out/bin/pi-roam \
      --add-flags $out/lib/pi-roam/node_modules/@earendil-works/pi-roam/dist/pi-roam.js
    runHook postInstall
  '';

  # The daemons are static builds for other systems, and are checked by SHA-256.
  dontStrip = true;
  dontPatchELF = true;

  doInstallCheck = true;
  installCheckPhase = ''
    runHook preInstallCheck
    HOME=$(mktemp -d) $out/bin/pi-roam paths --json
    runHook postInstallCheck
  '';

  meta = {
    description = "Pi Roam server: one Pi per person, where people and agents work together";
    homepage = "https://github.com/earendil-works/pi/tree/main/apps/roam";
    changelog = "https://github.com/earendil-works/pi/releases/tag/v${finalAttrs.version}";
    license = lib.licenses.mit;
    platforms = [
      "x86_64-linux"
      "aarch64-linux"
      "aarch64-darwin"
    ];
    sourceProvenance = with lib.sourceTypes; [
      fromSource
      binaryNativeCode # pi-env's daemons and esbuild
    ];
    mainProgram = "pi-roam";
  };
})
