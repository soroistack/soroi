import {
  reportServerError,
  startServerErrors,
} from "@soroi/suite/telemetry-server";
import { TRPCError } from "@trpc/server";
import { definePlugin } from "nitro";
import { scrubReport } from "~/platform/report-scrub";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

function reportLoggedErrors() {
  const log = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    log(...args);
    const error = args.find((arg) => arg instanceof Error);
    if (!error) return;
    if (!(error instanceof TRPCError)) return reportServerError(error);
    if (error.code === "INTERNAL_SERVER_ERROR")
      reportServerError(error.cause ?? error);
  };
}

export default definePlugin((nitroApp) => {
  startServerErrors("deploy", SOROI_DOMAIN, scrubReport);
  reportLoggedErrors();
  nitroApp.hooks.hook("error", (error, { event }) =>
    reportServerError(error, event?.req),
  );
});
