import { StrictMode, startTransition } from "react";
import { startTelemetry } from "@soroi/suite/telemetry-client";
import { StartClient } from "@tanstack/react-start/client";
import { hydrateRoot } from "react-dom/client";
import { scrubReport } from "~/platform/report-scrub";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

startTelemetry("deploy", SOROI_DOMAIN, scrubReport);

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient />
    </StrictMode>,
  );
});
