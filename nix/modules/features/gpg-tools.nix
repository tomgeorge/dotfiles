{
  flake.modules = {
    homeManager.gpgTools =
      { pkgs, ... }:
      {
        home.packages = [ pkgs.paperkey ];
      };
  };
}
