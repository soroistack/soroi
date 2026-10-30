import type { LaunchOptions } from "~/features/projects/server/service";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { HardDrive } from "lucide-react";
import { LaunchCard } from "~/features/home/components/LaunchCard";
import { nextFreeName } from "~/features/home/home";
import { findLocation } from "~/features/locations/locations";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { ChoiceGroup } from "~/features/projects/components/ChoiceGroup";
import { locationLabel, STORAGE_SIZES_GB } from "~/features/projects/projects";
import { formatBytes } from "~/features/servers/format-metrics";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Select } from "~/ui/Select";

type Kind = "disk" | "files";

interface StorageCardProps {
  options: LaunchOptions;
}

// Two plain kinds of storage: an extra disk for one server (a volume), or file storage
// for backups and sharing (a Storage Box).
export function StorageCard({ options }: StorageCardProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: servers } = useSuspenseQuery(trpc.servers.list.queryOptions());
  const { data: volumes } = useSuspenseQuery(trpc.volumes.list.queryOptions());
  const { data: boxes } = useSuspenseQuery(
    trpc.storageBoxes.list.queryOptions(),
  );
  const [kind, setKind] = useState<Kind>("disk");
  const [serverId, setServerId] = useState(servers[0]?.id ?? "");
  const [sizeGb, setSizeGb] = useState<string>(String(STORAGE_SIZES_GB[0]));
  const server = servers.find((entry) => entry.id === serverId) ?? servers[0];
  const prices = options.locations.find(
    (location) => location.code === server?.location,
  )?.storage;
  const diskCents =
    prices?.find((entry) => String(entry.sizeGb) === sizeGb)?.monthlyCents ??
    null;
  const box = options.storageBox;

  const disk = usePlannedChange(trpc.volumes, {
    onExecuted: async ({ result }) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.volumes.list.queryKey(),
      });
      const id = (result as { id?: string } | null)?.id;
      if (id)
        await navigate({ to: "/volumes/$volumeId", params: { volumeId: id } });
    },
  });
  const files = usePlannedChange(trpc.storageBoxes, {
    onExecuted: async ({ result }) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.storageBoxes.list.queryKey(),
      });
      const id = (result as { id?: string } | null)?.id;
      // The detail page shows the generated password once.
      if (id) {
        await navigate({
          to: "/storage-boxes/$storageBoxId",
          params: { storageBoxId: id },
        });
      }
    },
  });

  function addDisk() {
    const location = server ? findLocation(server.location)?.code : undefined;
    if (!server || !location) return;
    void disk.start({
      operation: "volume.create",
      input: {
        name: nextFreeName(
          `${server.name}-data`,
          volumes.map((volume) => volume.name),
        ),
        sizeGb: Number(sizeGb),
        location,
        serverId: server.id,
        automount: true,
      },
    });
  }

  function addFiles() {
    const location = box ? findLocation(box.location)?.code : undefined;
    if (!box || !location) return;
    void files.start({
      operation: "storage_box.create",
      input: {
        name: nextFreeName(
          "files",
          boxes.map((entry) => entry.name),
        ),
        type: box.type,
        location,
      },
    });
  }

  return (
    <LaunchCard
      icon={HardDrive}
      title="Storage"
      description={
        kind === "disk"
          ? "An extra disk for a server, mounted under /mnt."
          : "File storage for backups and sharing, reachable over SFTP."
      }
      monthlyCents={kind === "disk" ? diskCents : (box?.monthlyCents ?? null)}
      priceNote={
        kind === "disk"
          ? "Launch a server first"
          : "File storage is not available right now"
      }
      action={
        kind === "disk" ? (
          <Button
            size="sm"
            onClick={addDisk}
            loading={disk.planning}
            disabled={!server || diskCents === null}
          >
            Add disk
          </Button>
        ) : (
          <Button
            size="sm"
            onClick={addFiles}
            loading={files.planning}
            disabled={!box}
          >
            Add file storage
          </Button>
        )
      }
    >
      <ChoiceGroup
        id="home-storage-kind"
        label="Kind of storage"
        value={kind}
        onChange={setKind}
        choices={[
          { value: "disk", label: "Extra disk" },
          { value: "files", label: "File storage" },
        ]}
      />
      {kind === "disk" ? (
        server ? (
          <>
            <label htmlFor="home-disk-server" className="sr-only">
              Server
            </label>
            <Select
              id="home-disk-server"
              value={server.id}
              onValueChange={setServerId}
              items={servers.map((entry) => ({
                value: entry.id,
                label: `For ${entry.name}`,
                detail: entry.location,
              }))}
            />
            <ChoiceGroup
              id="home-disk-size"
              label="Disk size"
              value={sizeGb}
              onChange={setSizeGb}
              choices={STORAGE_SIZES_GB.slice(0, 3).map((gb) => ({
                value: String(gb),
                label: `${gb} GB`,
              }))}
            />
          </>
        ) : (
          <p className="text-fg-muted text-[0.8125rem]">
            A disk belongs to one server. Launch a server first.
          </p>
        )
      ) : box ? (
        <p className="text-fg-muted text-[0.8125rem]">
          {formatBytes(box.sizeBytes)} in {locationLabel(box.location)}. The
          password shows once, on the next page.
        </p>
      ) : null}
      <PlanConfirmDialog change={disk} confirmLabel="Add disk" />
      <PlanConfirmDialog change={files} confirmLabel="Add file storage" />
    </LaunchCard>
  );
}
