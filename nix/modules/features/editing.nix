{
  flake.modules = {
    homeManager.editing =
      { pkgs, lib, ... }:
      {
        # nvim-treesitter compiles parsers with cc; macOS gets it from Xcode.
        home.packages =
          lib.optionals pkgs.stdenv.hostPlatform.isLinux [ pkgs.gcc ]
          ++ (with pkgs; [
            bash-language-server
            clj-kondo
            clojure-lsp
            fish-lsp
            golangci-lint
            htmx-lsp2
            lua-language-server
            stylua
            luajitPackages.luacheck
            nixd
            nixfmt
            shellcheck
            shfmt
            tailwindcss-language-server
            tree-sitter
            typescript-language-server
          ]);
      };
  };
}
