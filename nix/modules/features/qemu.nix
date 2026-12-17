{
  flake.modules = {
    darwin.qemu =
      { pkgs, ... }:
      {
        environment.systemPackages = [ pkgs.qemu ];
      };
  };
}
