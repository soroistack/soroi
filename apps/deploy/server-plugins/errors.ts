import {
  reportServerError,
  startServerErrors,
} from "@soroi/suite/telemetry-server";
import { definePlugin } from "nitro";
import { scrubReport } from "~/platform/report-scrub";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export default definePlugin((nitroApp) => {
  startServerErrors("deploy", SOROI_DOMAIN, scrubReport);
  nitroApp.hooks.hook("error", (error, { event }) =>
    reportServerError(error, event?.req),
  );
});
