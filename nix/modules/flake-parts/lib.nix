{
  inputs,
  lib,
  flake-parts-lib,
  ...
}:

let
  systems = [
    "aarch64-darwin"
    "x86_64-linux"
  ];
  # Shared across standalone homeConfigurations on the same system so nixpkgs
  # isn't re-evaluated per workstation.
  pkgsFor = lib.genAttrs systems (
    system:
    import inputs.nixpkgs {
      inherit system;
      config.allowUnfree = true;
    }
  );
in
{
  imports = [ inputs.flake-parts.flakeModules.modules ];

  options.flake = flake-parts-lib.mkSubmoduleOptions {
    lib = lib.mkOption {
      type = lib.types.lazyAttrsOf lib.types.raw;
      default = { };
    };
  };

  config.systems = systems;

  config.flake.lib = {
    mkDarwin = system: name: {
      ${name} = inputs.nix-darwin.lib.darwinSystem {
        modules = [
          inputs.self.modules.darwin.userOptions
          inputs.self.modules.darwin.${name}
          inputs.self.modules.darwin.common
          inputs.self.modules.darwin.llm-agents-cache
          inputs.self.modules.darwin.nix-gc
          { nixpkgs.hostPlatform = lib.mkDefault system; }
        ];
      };
    };

    # Standalone home-manager, for machines whose system Nix doesn't manage.
    # `module` names a flake.modules.homeManager entry, usually a user.
    mkHome = system: name: module: {
      ${name} = inputs.home-manager.lib.homeManagerConfiguration {
        pkgs = pkgsFor.${system};
        modules = [
          inputs.self.modules.homeManager.userOptions
          inputs.self.modules.homeManager.${module}
        ];
      };
    };

    mkNixos = system: name: {
      ${name} = inputs.nixpkgs.lib.nixosSystem {
        modules = [
          inputs.self.modules.nixos.userOptions
          inputs.self.modules.nixos.${name}
          inputs.self.modules.nixos.llm-agents-cache
          inputs.self.modules.nixos.nix-gc
          { nixpkgs.hostPlatform = lib.mkDefault system; }
        ];
      };
    };
  };
}
