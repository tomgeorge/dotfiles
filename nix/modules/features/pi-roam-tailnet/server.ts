// The same two contributions as the built-in Public address plugin, but from
// the environment (pi-roam.nix) instead of a list someone edits after signing
// in, which on a headless machine they can't do until the name is allowed.
import { contribute, defineFacet, plugin } from "@earendil-works/pi-roam/v1";
import { Http, PublicAddresses } from "@earendil-works/pi-roam/v1/server";

const host = process.env.PI_ROAM_HOST;
if (!host) throw new Error("tg.tailnet-host: PI_ROAM_HOST is not set");

export default defineFacet((server) => {
  contribute(server, plugin("tg.tailnet-host").id("host"), (self) => {
    self.contribute(Http, { hosts: [host] });
    self.contribute(PublicAddresses, { kind: "host", origin: `https://${host}` });
  });
});
