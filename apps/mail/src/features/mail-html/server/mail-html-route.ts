import { defineHandler } from "nitro/h3";
import { serveMailHtml } from "~/features/mail-html/server/mail-html";

// A plain Nitro route, like the attachments: in dev, Nitro hands some browser requests to Vite unless
// an explicit Nitro route matches.
export default defineHandler((event) =>
  serveMailHtml(event.req, event.context.params?.id ?? ""),
);
