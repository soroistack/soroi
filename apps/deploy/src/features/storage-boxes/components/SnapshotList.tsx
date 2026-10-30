import type { StorageBoxDetailData } from "~/features/storage-boxes/storage-box-types";
import { Trash2 } from "lucide-react";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { Badge } from "~/ui/Badge";
import { GlassPanel } from "~/ui/GlassPanel";
import { IconButton } from "~/ui/IconButton";

interface SnapshotListProps {
  snapshots: StorageBoxDetailData["snapshots"];
  disabled: boolean;
  onDelete: (snapshotId: number) => void;
}

export function SnapshotList({
  snapshots,
  disabled,
  onDelete,
}: SnapshotListProps) {
  return (
    <GlassPanel>
      <ul className="divide-line divide-y">
        {snapshots.map((snapshot) => (
          <li
            key={snapshot.id}
            className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-5"
          >
            <span className="font-mono text-sm">{snapshot.name}</span>
            {snapshot.automatic ? <Badge>Scheduled</Badge> : null}
            <span className="text-fg-muted font-mono text-sm tabular-nums">
              {formatBytes(snapshot.sizeBytes)}
            </span>
            {snapshot.description ? (
              <span className="text-fg-muted text-sm">
                {snapshot.description}
              </span>
            ) : null}
            <IconButton
              size="sm"
              className="ml-auto"
              label={`Delete snapshot ${snapshot.name}`}
              icon={<Trash2 />}
              disabled={disabled}
              onClick={() => onDelete(snapshot.id)}
            />
          </li>
        ))}
        {snapshots.length === 0 ? (
          <li className="text-fg-muted px-5 py-4 text-sm">No snapshots yet.</li>
        ) : null}
      </ul>
    </GlassPanel>
  );
}
