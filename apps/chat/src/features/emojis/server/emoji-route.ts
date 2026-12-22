import { defineHandler } from "nitro/h3";
import { serveEmoji } from "~/features/emojis/server/http";

// A plain Nitro route for the same reason as /api/files/:id: in dev, image requests skip TanStack routes.
export default defineHandler((event) =>
  serveEmoji(event.req, event.context.params?.id ?? ""),
);
