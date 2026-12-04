import { defineHandler } from "nitro/h3";
import { resetTilesArchive, tilesArchive } from "~/features/tiles/server/tiles";

const NUMBER = /^\d+$/;

// Serves z/x/y vector tiles from the PMTiles file, so the web map and the phone app need
// no PMTiles support of their own. Tiles change only on a data rebuild.
export default defineHandler(async (event) => {
  const { z = "", x = "", y = "" } = event.context.params ?? {};
  const yValue = y.replace(/\.(mvt|pbf)$/, "");
  if (![z, x, yValue].every((part) => NUMBER.test(part))) {
    return new Response("Not found", { status: 404 });
  }
  let tile;
  try {
    tile = await tilesArchive().getZxy(Number(z), Number(x), Number(yValue));
  } catch (error) {
    resetTilesArchive();
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return new Response(
        "The map tiles are not built yet. Run pnpm data:tiles.",
        {
          status: 503,
        },
      );
    }
    throw error;
  }
  if (!tile?.data) return new Response(null, { status: 204 });
  return new Response(tile.data, {
    headers: {
      "content-type": "application/vnd.mapbox-vector-tile",
      "cache-control": "public, max-age=86400",
      "access-control-allow-origin": "*",
    },
  });
});
