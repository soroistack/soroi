import { defineHandler } from "nitro/h3";
import { serveZip } from "~/features/downloads/server/zip-download";

export default defineHandler((event) => serveZip(event.req));
