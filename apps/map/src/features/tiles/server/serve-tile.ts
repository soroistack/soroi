import {
  resetTilesArchive,
  tilesArchive,
} from "~/features/tiles/server/tiles";

const NUMBER = /^\d+$/;

/** One z/x/y vector tile from a PMTiles file in the data folder. */
export async function serveTile(
  params: Record<string, string> | undefined,
  file: string,
): Promise<Response> {
  const { z = "", x = "", y = "" } = params ?? {};
  const yValue = y.replace(/\.(mvt|pbf)$/, "");
  if (![z, x, yValue].every((part) => NUMBER.test(part))) {
    return new Response("Not found", { status: 404 });
  }
  let tile;
  try {
    tile = await tilesArchive(file).getZxy(Number(z), Number(x), Number(yValue));
  } catch (error) {
    resetTilesArchive(file);
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return new Response(
        "The map tiles are not built yet. Run pnpm data:tiles.",
        { status: 503 },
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
}
