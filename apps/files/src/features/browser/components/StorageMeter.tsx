import { useSuspenseQuery } from "@tanstack/react-query";
import { formatBytes } from "~/features/nodes/file-types";
import { useTRPC } from "~/platform/trpc-client";

// Room used by the whole workspace, trash included.
export function StorageMeter() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.nodes.usage.queryOptions());
  const share = Math.min(1, data.usedBytes / data.quotaBytes);
  return (
    <div className="flex w-full max-w-md flex-col gap-1.5">
      <span className="bg-raised h-1.5 overflow-hidden rounded-full">
        <span
          className={
            share > 0.9 ? "bg-danger block h-full" : "bg-accent block h-full"
          }
          style={{
            width: `${Math.max(share * 100, data.usedBytes > 0 ? 1 : 0)}%`,
          }}
        />
      </span>
      <span className="text-fg-muted text-caption">
        {formatBytes(data.usedBytes)} of {formatBytes(data.quotaBytes)} used in
        this workspace. Files up to {formatBytes(data.maxFileBytes)}.
      </span>
    </div>
  );
}
