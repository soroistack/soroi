import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { formatCents } from "~/features/billing/format-money";
import { findLocation } from "~/features/locations/locations";
import { AttachVolumeDialog } from "~/features/volumes/components/AttachVolumeDialog";
import { DeleteVolumeButton } from "~/features/volumes/components/DeleteVolumeButton";
import { DetachVolumeButton } from "~/features/volumes/components/DetachVolumeButton";
import { MountInstructions } from "~/features/volumes/components/MountInstructions";
import { RenameVolumeDialog } from "~/features/volumes/components/RenameVolumeDialog";
import { ResizeVolumeDialog } from "~/features/volumes/components/ResizeVolumeDialog";
import { VolumeStatusBadge } from "~/features/volumes/components/VolumeStatusBadge";
import { useTRPC } from "~/platform/trpc-client";
import { Card } from "~/ui/Card";
import { PageHeader } from "~/ui/PageHeader";

export function VolumeDetail({ volumeId }: { volumeId: string }) {
  const trpc = useTRPC();
  const { data: volume } = useSuspenseQuery(
    trpc.volumes.get.queryOptions({ id: volumeId }),
  );
  const location = findLocation(volume.location);

  const facts = [
    { label: "Size", value: `${volume.sizeGb} GB`, mono: true },
    {
      label: "Location",
      value: location
        ? `${location.city} (${volume.location})`
        : volume.location,
    },
    { label: "File system", value: volume.format ?? "Unformatted" },
    {
      label: "Price",
      value:
        volume.monthlyCents === null
          ? "Unavailable"
          : `${formatCents(volume.monthlyCents)} per month, at most`,
      mono: true,
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      <Link
        to="/volumes"
        className="text-fg-muted hover:text-fg inline-flex items-center gap-1.5 self-start text-sm"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Volumes
      </Link>
      <PageHeader
        title={volume.name}
        meta={volume.id}
        actions={
          <>
            <RenameVolumeDialog volume={volume} />
            <DeleteVolumeButton volume={volume} />
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Volume"
          actions={<VolumeStatusBadge status={volume.status} />}
        >
          <dl className="flex flex-col gap-3 text-sm">
            {facts.map((fact) => (
              <div key={fact.label} className="flex justify-between gap-4">
                <dt className="text-fg-muted">{fact.label}</dt>
                <dd
                  className={
                    fact.mono ? "text-fg font-mono tabular-nums" : "text-fg"
                  }
                >
                  {fact.value}
                </dd>
              </div>
            ))}
          </dl>
          <div className="flex justify-end">
            <ResizeVolumeDialog volume={volume} />
          </div>
        </Card>
        <Card
          title="Server"
          description={
            volume.server
              ? "The volume is attached. Unmount it before you detach it."
              : volume.attachedElsewhere
                ? "The volume is attached to a server Orbit does not list yet."
                : "The volume is detached. Attach it to a server in the same location."
          }
        >
          {volume.server ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                to="/servers/$serverId"
                params={{ serverId: volume.server.id }}
                className="text-fg hover:text-ion font-medium underline-offset-4 hover:underline"
              >
                {volume.server.name}
              </Link>
              <DetachVolumeButton volume={volume} />
            </div>
          ) : volume.attachedElsewhere ? null : (
            <div className="flex justify-end">
              <AttachVolumeDialog volume={volume} />
            </div>
          )}
        </Card>
      </div>
      <MountInstructions volume={volume} />
    </div>
  );
}
