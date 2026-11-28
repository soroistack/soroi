import { definePlugin } from "nitro";
import { startLinkedSync } from "~/features/linked/server/sync-loop";
import { startMirroring } from "~/features/mirrors/server/service";
import { startSweeping } from "~/features/pipelines/server/runners";
import { env } from "~/platform/env";

// Background work of a running server. CLI mode runs one command and exits, so it starts none.
export default definePlugin(() => {
  if (env.PLAINGIT_CLI) return;
  startSweeping();
  startMirroring();
  startLinkedSync();
});
