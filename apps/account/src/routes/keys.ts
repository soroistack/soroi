import { appUrl } from "@soroi/suite/urls";
import { createFileRoute } from "@tanstack/react-router";
import { env } from "~/platform/env";

// SDK keys moved to Soroi Deploy. Old links and bookmarks land there.
export const Route = createFileRoute("/keys")({
  server: {
    handlers: {
      GET: () =>
        Response.redirect(appUrl("deploy", env.SOROI_DOMAIN, "/sdk-keys"), 308),
    },
  },
});
