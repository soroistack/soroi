import {
  reportServerError,
  startServerErrors,
} from "@soroi/suite/telemetry-server";
import { definePlugin } from "nitro";

import { SOROI_DOMAIN } from "../src/platform/suite-domain";

export default definePlugin((nitroApp) => {
  startServerErrors("analytics", SOROI_DOMAIN);
  nitroApp.hooks.hook("error", (error, { event }) =>
    reportServerError(error, event?.req),
  );
});
