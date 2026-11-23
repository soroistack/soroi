import type { ServerDetailData } from "~/features/servers/server-outputs";
import { DeleteServerButton } from "~/features/servers/components/DeleteServerButton";
import { RebuildServerDialog } from "~/features/servers/components/RebuildServerDialog";
import { ResizeServerDialog } from "~/features/servers/components/ResizeServerDialog";
import { Card } from "~/ui/Card";

interface DangerZoneProps {
  server: ServerDetailData;
  onPlanStarted: (planId: string) => void;
}

export function DangerZone({ server, onPlanStarted }: DangerZoneProps) {
  const remove = {
    title: server.own ? "Remove from Dokkr" : "Delete",
    text: server.own
      ? "Dokkr stops deploying to it. The server keeps running at your provider."
      : "Delete the server, its disk and its auto-delete IPs. Volumes stay.",
    action: <DeleteServerButton server={server} />,
  };
  // Dokkr has no cloud API for an own server, so it cannot resize or rebuild it.
  const rows = server.own
    ? [remove]
    : [
        {
          title: "Resize",
          text: "Change vCPU, memory and disk. The server must be shut down.",
          action: (
            <ResizeServerDialog server={server} onPlanStarted={onPlanStarted} />
          ),
        },
        {
          title: "Rebuild",
          text: "Erase the disk and install a fresh operating system. IPs stay.",
          action: (
            <RebuildServerDialog
              server={server}
              onPlanStarted={onPlanStarted}
            />
          ),
        },
        remove,
      ];

  return (
    <Card
      title="Danger zone"
      description="Each change shows its exact plan before it runs."
      className="border-danger/25"
    >
      <ul className="divide-line flex flex-col divide-y">
        {rows.map((row) => (
          <li
            key={row.title}
            className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex flex-col gap-0.5">
              <span className="text-fg text-sm font-medium">{row.title}</span>
              <span className="text-fg-muted text-sm">{row.text}</span>
            </div>
            <div className="shrink-0">{row.action}</div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
