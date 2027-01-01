import { defineHandler } from "nitro/h3";
import { serveMailHtml } from "~/features/mail-html/server/mail-html";

export default defineHandler((event) =>
  serveMailHtml(event.req, event.context.params?.id ?? ""),
);
