import { HOST_PATCHING_FILES } from "~/features/apps/engine/host-patching";

import type { HostContext } from "./host-context";

// Servers set up before a change to these files get it here. A failed write stops the rest,
// so the Docker and Caddy origins never apply without their version pins.
export async function ensureHostPatching(
  ctx: Pick<HostContext, "files" | "log">,
) {
  for (const file of HOST_PATCHING_FILES) {
    try {
      if ((await ctx.files.read(file.path)) === file.content) continue;
      await ctx.files.write(file.path, file.content, 0o644);
    } catch (error) {
      ctx.log(
        `Could not write ${file.path}: ${error instanceof Error ? error.message : "error"}`,
      );
      return;
    }
  }
}
