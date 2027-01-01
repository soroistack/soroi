import { StrictMode, startTransition } from "react";
import { suiteRuntime } from "@soroi/suite/runtime";
import { startTelemetry } from "@soroi/suite/telemetry-client";
import { StartClient } from "@tanstack/react-start/client";
import { hydrateRoot } from "react-dom/client";

startTelemetry("games", suiteRuntime.domain);

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient />
    </StrictMode>,
  );
});
