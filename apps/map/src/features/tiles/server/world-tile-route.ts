import { defineHandler } from "nitro/h3";
import { serveTile } from "~/features/tiles/server/serve-tile";
import { env } from "~/platform/env";

// The low-detail world tiles (Natural Earth), drawn under and around the region tiles.
export default defineHandler((event) =>
  serveTile(event.context.params, env.MAP_WORLD_TILES),
);
