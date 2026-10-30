import { useSuspenseQuery } from "@tanstack/react-query";
import { ExtraDisksSection } from "~/features/storage/components/ExtraDisksSection";
import { FileStorageSection } from "~/features/storage/components/FileStorageSection";
import { useTRPC } from "~/platform/trpc-client";
import { PageHeader } from "~/ui/PageHeader";

export function StoragePage() {
  const trpc = useTRPC();
  const { data: volumes } = useSuspenseQuery(trpc.volumes.list.queryOptions());
  const { data: boxes } = useSuspenseQuery(
    trpc.storageBoxes.list.queryOptions(),
  );
  const count = volumes.length + boxes.length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Storage"
        description="Extra disks for your servers, and file storage for backups. Prices per month, excl. VAT."
        meta={`${count} ${count === 1 ? "item" : "items"}`}
      />
      <ExtraDisksSection />
      <FileStorageSection />
    </div>
  );
}
