import { defineHandler } from "nitro";
import { getPicture } from "~/features/social-api/server/picture";

// A Nitro route, not a TanStack one: the dev server sends image requests past the TanStack routes.
export default defineHandler((event) =>
  getPicture(event.req, event.context.params?.id ?? ""),
);
