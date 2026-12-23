import { defineHandler } from "nitro/h3";
import { serveAttachment } from "~/features/attachments/server/attachment";

export default defineHandler((event) =>
  serveAttachment(
    event.req,
    event.context.params?.id ?? "",
    event.context.params?.part ?? "",
  ),
);
