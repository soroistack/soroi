import {
  reportServerError,
  startServerErrors,
} from "@soroi/suite/telemetry-server";
import { definePlugin } from "nitro";

import { SOROI_DOMAIN } from "../src/features/brand/brand";

export default definePlugin((nitroApp) => {
  startServerErrors("site", SOROI_DOMAIN);
  nitroApp.hooks.hook("error", (error, { event }) =>
    reportServerError(error, event?.req),
  );
});
