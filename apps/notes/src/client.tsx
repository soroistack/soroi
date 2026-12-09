import { StrictMode, startTransition } from "react";
import { StartClient } from "@tanstack/react-start/client";
import { hydrateRoot } from "react-dom/client";
import { startTelemetry } from "~/platform/telemetry";

// TanStack Start's default client entry, with Soroi Errors and Analytics started before React.
startTelemetry();

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient />
    </StrictMode>,
  );
});
