import { defineHandler } from "nitro/h3";
import { serveAsset } from "~/features/assets/server/assets-api";

// A plain Nitro route, not a TanStack one: in dev, Nitro hands image requests to Vite's
// static files unless an explicit Nitro route matches, so <img> tags would get a 404.
export default defineHandler((event) =>
  serveAsset(event.context.params?.id ?? ""),
);
