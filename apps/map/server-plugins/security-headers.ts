import { definePlugin } from "nitro";
import { H3Event } from "nitro/h3";

import { MAP_HEADERS } from "./map-headers";

// routeRules add the headers to normal responses. On 4xx and 5xx h3 keeps only the error headers.
export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook("request", (event) => {
    if (!(event instanceof H3Event)) return;
    for (const [name, value] of Object.entries(MAP_HEADERS)) {
      event.res.errHeaders.set(name, value);
    }
  });
});
