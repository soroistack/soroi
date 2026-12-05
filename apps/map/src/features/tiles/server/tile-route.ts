import { defineHandler } from "nitro/h3";
import { serveTile } from "~/features/tiles/server/serve-tile";
import { env } from "~/platform/env";

// Serves the region's z/x/y vector tiles from its PMTiles file, so the web map and the
// phone app need no PMTiles support of their own. Tiles change only on a data rebuild.
export default defineHandler((event) =>
  serveTile(event.context.params, env.MAP_TILES),
);
