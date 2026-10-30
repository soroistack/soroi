import type { BackupBoxRow } from "~/features/admin/admin-types";
import { Link } from "@tanstack/react-router";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
import { GlassPanel } from "~/ui/GlassPanel";
import { Meter } from "~/ui/Meter";

function gigabytes(bytes: number) {
  return `${(bytes / 1024 ** 3).toFixed(0)} GB`;
}

// Disk and sub-account use of every Orbit backup box. Shared by the overview and its own page.
export function BackupBoxFill({ boxes }: { boxes: readonly BackupBoxRow[] }) {
  if (boxes.length === 0) {
    return (
      <GlassPanel className="text-fg-muted p-5 text-sm">
        No backup boxes yet. Add one on a backups project.
      </GlassPanel>
    );
  }
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {boxes.map((box) => {
        const disk =
          box.capacityBytes > 0 ? (box.usedBytes / box.capacityBytes) * 100 : 0;
        const slots =
          box.subaccountLimit > 0
            ? (box.subaccountCount / box.subaccountLimit) * 100
            : 0;
        return (
          <li key={box.id}>
            <GlassPanel className="flex flex-col gap-3 p-5">
              <div className="flex items-baseline justify-between gap-3">
                <Link
                  to="/admin/projects/$projectId"
                  params={{ projectId: box.projectId }}
                  className="text-fg hover:text-ion text-sm font-medium"
                >
                  {box.name}
                </Link>
                <span className="text-fg-subtle font-mono text-xs">
                  {box.location}
                  {box.projectName ? ` · ${box.projectName}` : ""}
                </span>
              </div>
              <div className="flex flex-col gap-1.5">
                <div className="text-fg-muted flex justify-between text-xs">
                  <span>Disk</span>
                  <span className="font-mono tabular-nums">
                    {gigabytes(box.usedBytes)} of {gigabytes(box.capacityBytes)}
                  </span>
                </div>
                <Meter value={disk} label={`${box.name} disk use`} />
              </div>
              <div className="flex flex-col gap-1.5">
                <div className="text-fg-muted flex justify-between text-xs">
                  <span>Sub-accounts</span>
                  <span className="font-mono tabular-nums">
                    {box.subaccountCount} of {box.subaccountLimit}
                  </span>
                </div>
                <Meter value={slots} label={`${box.name} sub-account slots`} />
              </div>
              <p className="text-fg-subtle text-xs">
                {box.acceptsAccounts
                  ? "Takes new servers"
                  : "Closed to new servers"}
                {" · stats "}
                {box.statsSyncedAt ? (
                  <TimeAgo at={box.statsSyncedAt} />
                ) : (
                  "never synced"
                )}
              </p>
            </GlassPanel>
          </li>
        );
      })}
    </ul>
  );
}
