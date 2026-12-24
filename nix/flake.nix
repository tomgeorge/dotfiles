{
  description = "tgeorge's unified nix config";

  # Read before anything builds, so a fresh host gets the llm-agents cache on
  # its first switch: `sudo nixos-rebuild switch --accept-flake-config`.
  # Afterwards nix.conf carries it (features/llm-agents.nix).
  nixConfig = {
    extra-substituters = [ "https://cache.numtide.com" ];
    extra-trusted-public-keys = [ "niks3.numtide.com-1:DTx8wZduET09hRmMtKdQDxNNthLQETkc/yaX7M4qK0g=" ];
  };

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";
    # Only for pi-roam's Node: it needs 26.15.1, which nixpkgs-unstable doesn't
    # have yet. Drop this once `nixpkgs` does (flake-parts/packages.nix).
    nixpkgs-small.url = "github:NixOS/nixpkgs/nixos-unstable-small";
    # shortcut: babashka (graalvm native-image) fails against glibc 2.44's static libs
    # in newer nixpkgs; drop this and its use in langs.nix once babashka builds again.
    nixpkgs-babashka.url = "github:NixOS/nixpkgs/93a9ed0a866099a230ed5146a5bb7d16fd5c9b14";
    # Agent CLIs (claude-code, codex) and hunk, updated a few times a day.
    # No nixpkgs follows: their binary cache only hits on their own nixpkgs.
    llm-agents.url = "github:numtide/llm-agents.nix";

    flake-parts = {
      url = "github:hercules-ci/flake-parts";
      inputs.nixpkgs-lib.follows = "nixpkgs";
    };
    import-tree.url = "github:vic/import-tree";

    nix-darwin = {
      url = "github:nix-darwin/nix-darwin/master";
      inputs.nixpkgs.follows = "nixpkgs";
    };

    home-manager = {
      url = "github:nix-community/home-manager";
      inputs.nixpkgs.follows = "nixpkgs";
    };

    nix-homebrew.url = "github:zhaofengli/nix-homebrew";
    homebrew-core = {
      url = "github:homebrew/homebrew-core";
      flake = false;
    };
    homebrew-cask = {
      url = "github:homebrew/homebrew-cask";
      flake = false;
    };
    homebrew-chainguard = {
      url = "github:chainguard-dev/homebrew-tap";
      flake = false;
    };
    homebrew-schpet = {
      url = "github:schpet/homebrew-tap";
      flake = false;
    };
    homebrew-tomobar = {
      url = "github:ArtemYurov/homebrew-tomobar";
      flake = false;
    };
    noctalia = {
      url = "github:noctalia-dev/noctalia-shell";
      inputs.nixpkgs.follows = "nixpkgs";
    };
    # Rex's own flake on its snapshot channel; `nix flake update rex` moves to the newest build.
    rex = {
      url = "https://pkgs.superlogical.com/rex/nix/snapshot.tar.gz";
      inputs.nixpkgs.follows = "nixpkgs";
    };
    # No nixpkgs.follows: hey's go.mod needs a newer go than our nixpkgs pin has.
    hey-cli.url = "github:basecamp/hey-cli";
  };

  outputs = inputs: inputs.flake-parts.lib.mkFlake { inherit inputs; } (inputs.import-tree ./modules);
}
