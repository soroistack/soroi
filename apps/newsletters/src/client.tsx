import { StrictMode, startTransition } from "react";
import { startTelemetry } from "@soroi/suite/telemetry-client";
import { StartClient } from "@tanstack/react-start/client";
import { hydrateRoot } from "react-dom/client";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const isUnsubscribePage = window.location.pathname.startsWith("/u/");
if (!isUnsubscribePage) startTelemetry("newsletters", SOROI_DOMAIN);

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient />
    </StrictMode>,
  );
});
