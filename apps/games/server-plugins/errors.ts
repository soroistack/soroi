import { suiteRuntime } from "@soroi/suite/runtime";
import {
  reportServerError,
  startServerErrors,
} from "@soroi/suite/telemetry-server";
import { definePlugin } from "nitro";

export default definePlugin((nitroApp) => {
  startServerErrors("games", suiteRuntime.domain);
  nitroApp.hooks.hook("error", (error, { event }) =>
    reportServerError(error, event?.req),
  );
});
