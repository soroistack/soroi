import { definePlugin } from "nitro";
import { H3Event } from "nitro/h3";

const SLOW_UPLOAD_LIMIT_MS = 6 * 60 * 60 * 1000;

export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook("request", (event) => {
    if (!(event instanceof H3Event)) return;
    const socket = event.req.runtime?.node?.req.socket as
      | { server?: { requestTimeout: number } }
      | undefined;
    if (socket?.server) socket.server.requestTimeout = SLOW_UPLOAD_LIMIT_MS;
  });
});
