import { StrictMode, startTransition } from "react";
import { startTelemetry } from "@soroi/suite/telemetry-client";
import { StartClient } from "@tanstack/react-start/client";
import { hydrateRoot } from "react-dom/client";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// TanStack Start's default client entry, with Soroi Errors and Analytics started before React.
// Not on an invite link: Analytics stores the path, and whoever has the code sees the person's location.
if (!location.pathname.startsWith("/share/"))
  startTelemetry("map", SOROI_DOMAIN);

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient />
    </StrictMode>,
  );
});
