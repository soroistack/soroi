import { defineHandler } from "nitro/h3";
import { serveSharedFile } from "~/features/bridges/server/files";

export default defineHandler((event) => {
  const { link = "", file = "", key = "" } = event.context.params ?? {};
  return serveSharedFile(link, file, key);
});
