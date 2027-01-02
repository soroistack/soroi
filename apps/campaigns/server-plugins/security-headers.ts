import { SECURITY_HEADERS } from "@soroi/suite/security-headers";
import { definePlugin } from "nitro";
import { H3Event } from "nitro/h3";

export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook("request", (event) => {
    if (!(event instanceof H3Event)) return;
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      event.res.errHeaders.set(name, value);
    }
  });
});
