import { defineHandler } from "nitro/h3";
import { serveMedia } from "~/features/channels/server/media";

// A plain Nitro route, not a TanStack one: in dev, Nitro hands image requests to Vite's
// static files unless an explicit Nitro route matches, so <img> tags would get a 404.
export default defineHandler((event) =>
  serveMedia(
    event.req,
    event.context.params?.message ?? "",
    event.context.params?.index ?? "",
  ),
);
