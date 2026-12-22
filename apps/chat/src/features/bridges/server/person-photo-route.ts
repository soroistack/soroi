import { defineHandler } from "nitro/h3";
import { servePersonPhoto } from "~/features/bridges/server/files";

export default defineHandler((event) => {
  const { bot = "", user = "" } = event.context.params ?? {};
  return servePersonPhoto(event.req, bot, user);
});
