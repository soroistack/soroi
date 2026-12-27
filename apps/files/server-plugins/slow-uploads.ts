import { definePlugin } from "nitro";
import { H3Event } from "nitro/h3";

// Node stops a request after 5 minutes. A 2 GB file on a home connection takes longer.
const UPLOAD_TIME_LIMIT_MS = 6 * 60 * 60 * 1000;

export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook("request", (event) => {
    if (!(event instanceof H3Event)) return;
    const socket = event.req.runtime?.node?.req.socket as
      | { server?: { requestTimeout: number } }
      | undefined;
    if (socket?.server) socket.server.requestTimeout = UPLOAD_TIME_LIMIT_MS;
  });
});
