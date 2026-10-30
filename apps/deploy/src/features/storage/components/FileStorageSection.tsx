import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Archive } from "lucide-react";
import { formatCents } from "~/features/billing/format-money";
import { findLocation } from "~/features/locations/locations";
import { StorageBoxStatusBadge } from "~/features/storage-boxes/components/StorageBoxStatusBadge";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { CreateFileStorageDialog } from "~/features/storage/components/CreateFileStorageDialog";
import { FileStorageConnectDialog } from "~/features/storage/components/FileStorageConnectDialog";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { EmptyState } from "~/ui/EmptyState";
import { ProgressBar } from "~/ui/ProgressBar";

export function FileStorageSection() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: boxes } = useSuspenseQuery(
    trpc.storageBoxes.list.queryOptions(),
  );
  const { data: types } = useSuspenseQuery(
    trpc.storageBoxes.types.queryOptions(),
  );
  const [shown, setShown] = useState<string | null>(null);
  const create = <CreateFileStorageDialog onCreated={setShown} />;

  return (
    <Card
      title="File storage & backups"
      description="Large storage you reach over SFTP or rsync. Good for backups, media and archives."
      actions={boxes.length > 0 ? create : undefined}
    >
      {boxes.length === 0 ? (
        <EmptyState
          icon={Archive}
          title="No file storage yet"
          description="Add 1 TB or more for backups that live apart from your servers"
          action={create}
        />
      ) : (
        <ul className="divide-line flex flex-col divide-y">
          {boxes.map((box) => {
            const price = types
              .find((type) => type.name === box.type)
              ?.prices.find((entry) => entry.location === box.location);
            const used =
              box.sizeBytes > 0 ? (box.usedBytes / box.sizeBytes) * 100 : 0;
            return (
              <li
                key={box.id}
                className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-4"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex items-center gap-2">
                    <span className="text-fg truncate text-sm font-medium">
                      {box.name}
                    </span>
                    <StorageBoxStatusBadge status={box.status} />
                  </span>
                  <span className="text-fg-muted text-[0.8125rem]">
                    {findLocation(box.location)?.city ?? box.location} ·{" "}
                    {formatBytes(box.usedBytes)} of {formatBytes(box.sizeBytes)}{" "}
                    used
                  </span>
                  <ProgressBar
                    label={`${box.name} space used`}
                    value={used}
                    className="max-w-xs"
                  />
                </div>
                <span className="text-fg-muted w-24 font-mono text-sm tabular-nums sm:text-right">
                  {price ? `${formatCents(price.monthlyCents)}/mo` : "—"}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShown(box.id)}
                  {...prefetchOnIntent(
                    () =>
                      void queryClient.prefetchQuery(
                        trpc.storageBoxes.get.queryOptions({
                          storageBoxId: box.id,
                        }),
                      ),
                  )}
                >
                  Connect
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <FileStorageConnectDialog
        storageBoxId={shown}
        onClose={() => setShown(null)}
      />
    </Card>
  );
}
