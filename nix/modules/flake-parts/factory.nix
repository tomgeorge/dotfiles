{ lib, flake-parts-lib, ... }:

{
  options.flake = flake-parts-lib.mkSubmoduleOptions {
    factory = lib.mkOption {
      type = lib.types.lazyAttrsOf lib.types.raw;
      default = { };
    };
  };
}
