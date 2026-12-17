{ inputs, ... }:

{
  config.flake.factory.user =
    {
      name,
      username,
      userFullName,
      userEmail,
      gpgKeyId ? null,
    }:
    let
      user = {
        inherit
          username
          userFullName
          userEmail
          gpgKeyId
          ;
      };
    in
    {
      darwin."${name}" = {
        inherit user;

        users.users."${username}".home = "/Users/${username}";
        system.primaryUser = username;

        home-manager.users."${username}".imports = [
          inputs.self.modules.homeManager."${name}"
        ];
      };

      nixos."${name}" = {
        inherit user;

        users.users."${username}" = {
          isNormalUser = true;
          home = "/home/${username}";
          extraGroups = [
            "wheel"
            "networkmanager"
          ];
        };

        home-manager.users."${username}".imports = [
          inputs.self.modules.homeManager."${name}"
        ];
      };

      homeManager."${name}" = {
        inherit user;
      };
    };
}
