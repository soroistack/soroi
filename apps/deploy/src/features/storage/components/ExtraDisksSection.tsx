import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { HardDrive } from "lucide-react";
import { formatCents } from "~/features/billing/format-money";
import { findLocation } from "~/features/locations/locations";
import { CreateDiskDialog } from "~/features/storage/components/CreateDiskDialog";
import { DiskMountDialog } from "~/features/storage/components/DiskMountDialog";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { EmptyState } from "~/ui/EmptyState";

export function ExtraDisksSection() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: volumes } = useSuspenseQuery(trpc.volumes.list.queryOptions());
  const [shown, setShown] = useState<{ id: string; title: string } | null>(
    null,
  );

  return (
    <Card
      title="Extra disks"
      description="More space for a server, kept apart from its system disk."
      actions={
        volumes.length > 0 ? (
          <CreateDiskDialog
            onCreated={(id, title) => setShown({ id, title })}
          />
        ) : undefined
      }
    >
      {volumes.length === 0 ? (
        <EmptyState
          icon={HardDrive}
          title="No extra disks yet"
          description="Add one when a server runs out of space"
          action={
            <CreateDiskDialog
              onCreated={(id, title) => setShown({ id, title })}
            />
          }
        />
      ) : (
        <ul className="divide-line flex flex-col divide-y">
          {volumes.map((volume) => {
            const title = volume.server
              ? `Disk for ${volume.server.name}`
              : volume.attachedElsewhere
                ? volume.name
                : `${volume.name} (not attached)`;
            return (
              <li
                key={volume.id}
                className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-4"
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="text-fg truncate text-sm font-medium">
                    {title}
                  </span>
                  <span className="text-fg-muted text-[0.8125rem]">
                    {findLocation(volume.location)?.city ?? volume.location}
                    {volume.server ? ` · ${volume.name}` : ""}
                  </span>
                </div>
                <span className="text-fg font-mono text-sm tabular-nums">
                  {volume.sizeGb} GB
                </span>
                <span className="text-fg-muted w-24 font-mono text-sm tabular-nums sm:text-right">
                  {volume.monthlyCents === null
                    ? "—"
                    : `${formatCents(volume.monthlyCents)}/mo`}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShown({ id: volume.id, title })}
                  {...prefetchOnIntent(
                    () =>
                      void queryClient.prefetchQuery(
                        trpc.volumes.get.queryOptions({ id: volume.id }),
                      ),
                  )}
                >
                  How to use
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <DiskMountDialog
        volumeId={shown?.id ?? null}
        title={shown?.title ?? ""}
        onClose={() => setShown(null)}
      />
    </Card>
  );
}
