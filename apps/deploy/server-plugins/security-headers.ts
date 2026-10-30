import { definePlugin } from "nitro";
import { H3Event } from "nitro/h3";
import { SECURITY_HEADERS } from "~/platform/security-headers";

// routeRules add the headers to normal responses. On 4xx and 5xx h3 keeps only the error headers, so set them here too.
export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook("request", (event) => {
    if (!(event instanceof H3Event)) return;
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      event.res.errHeaders.set(name, value);
    }
  });
});
