import { defineHandler } from "nitro/h3";
import { serveMedia } from "~/features/media/server/serve";

// A plain Nitro route, not a TanStack one: in dev, Nitro hands image requests to Vite's
// static files unless an explicit Nitro route matches, so <img> tags would get a 404.
export default defineHandler((event) =>
  serveMedia(
    event.req,
    event.context.params?.id ?? "",
    event.context.params?.variant ?? "",
  ),
);
