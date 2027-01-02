import { defineHandler } from "nitro/h3";
import { serveOutsideFile } from "~/features/bridges/server/files";

export default defineHandler((event) => {
  const { id = "", index = "" } = event.context.params ?? {};
  return serveOutsideFile(event.req, id, index);
});
