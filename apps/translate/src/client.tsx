import { StrictMode, startTransition } from "react";
import { startTelemetry } from "@soroi/suite/telemetry-client";
import { StartClient } from "@tanstack/react-start/client";
import { hydrateRoot } from "react-dom/client";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// TanStack Start's default client entry, with Soroi Monitor and Analytics started before React.
startTelemetry("translate", SOROI_DOMAIN);

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient />
    </StrictMode>,
  );
});
