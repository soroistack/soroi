import { diskUsage } from "~/features/servers/disk-usage";

import type { HostContext } from "./host-context";

// Root disk of the server, where Docker keeps images and the build cache.
export async function readDiskSpace(ctx: Pick<HostContext, "run">) {
  const result = await ctx.run("df", ["-B1", "--output=size,used,avail", "/"]);
  const [, values] = result.stdout.trim().split("\n");
  const [size = 0, used = 0, avail] = (values ?? "")
    .trim()
    .split(/\s+/)
    .map(Number);
  return {
    total: size || 0,
    used: used || 0,
    free: avail !== undefined && Number.isFinite(avail) ? avail : null,
  };
}

// The same percent Soroi Deploy shows for the server. Null when df gave nothing.
export async function readDiskPercent(ctx: Pick<HostContext, "run">) {
  const space = await readDiskSpace(ctx);
  return (
    diskUsage({
      diskUsedBytes: space.used,
      diskTotalBytes: space.total,
      diskFreeBytes: space.free,
    })?.percent ?? null
  );
}
