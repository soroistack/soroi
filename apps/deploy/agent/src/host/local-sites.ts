import { z } from "zod/v4";
import { LOCAL_SITES_PATH } from "~/features/apps/engine/host-runtime";

import type { HostContext } from "./host-context";

// Sites the owner runs on the server outside Docker, for example Dokkr itself. The owner writes
// the file by hand. Dokkr never sends it, so an app deploy cannot take the domain or the upstream.
const localSiteSchema = z.object({
  domain: z.string(),
  // Only a port on this server. The file must not send traffic to another host.
  upstream: z.string().regex(/^(127\.0\.0\.1|localhost):\d{1,5}$/),
});

const localSitesSchema = z.array(localSiteSchema);

export type LocalSite = z.infer<typeof localSiteSchema>;

export async function readLocalSites(
  ctx: Pick<HostContext, "files">,
): Promise<LocalSite[]> {
  const text = await ctx.files.read(LOCAL_SITES_PATH);
  if (!text?.trim()) return [];
  const parsed = localSitesSchema.safeParse(JSON.parse(text));
  if (!parsed.success) {
    throw new Error(`${LOCAL_SITES_PATH} is not valid.`, {
      cause: parsed.error,
    });
  }
  return parsed.data;
}
