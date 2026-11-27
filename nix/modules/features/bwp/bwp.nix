{
  flake.modules = {
    # bwp: an fzf picker over Bitwarden logins that copies usernames,
    # passwords, and 2FA codes, for apps that can't run the Bitwarden
    # extension, such as terminal-browser.
    homeManager.bwp =
      { lib, pkgs, ... }:
      let
        tools = {
          bw = lib.getExe pkgs.bitwarden-cli;
          jq = lib.getExe pkgs.jq;
          fzf = lib.getExe pkgs.fzf;
        };
      in
      {
        home.packages = [ pkgs.bitwarden-cli ];

        xdg.configFile = {
          "fish/functions/bwp.fish".source = pkgs.replaceVars ./bwp.fish (tools // { itemsJq = ./items.jq; });
          "fish/functions/__bwp_copy.fish".source = pkgs.replaceVars ./__bwp_copy.fish {
            inherit (tools) bw;
          };
        };
      };
  };
}
