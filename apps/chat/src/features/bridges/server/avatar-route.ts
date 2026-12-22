import { defineHandler } from "nitro/h3";
import { serveAvatar } from "~/features/bridges/server/avatar";

export default defineHandler((event) => {
  const { color = "", initials = "" } = event.context.params ?? {};
  return serveAvatar(color, decodeURIComponent(initials));
});
