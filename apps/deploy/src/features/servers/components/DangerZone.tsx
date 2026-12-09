import type { ServerDetailData } from "~/features/servers/server-outputs";
import { useT } from "~/features/i18n/use-t";
import { DeleteServerButton } from "~/features/servers/components/DeleteServerButton";
import { RebuildServerDialog } from "~/features/servers/components/RebuildServerDialog";
import { ResizeServerDialog } from "~/features/servers/components/ResizeServerDialog";
import { Card } from "~/ui/Card";

interface DangerZoneProps {
  server: ServerDetailData;
  onPlanStarted: (planId: string) => void;
}

export function DangerZone({ server, onPlanStarted }: DangerZoneProps) {
  const t = useT();
  const rows = [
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
        <RebuildServerDialog server={server} onPlanStarted={onPlanStarted} />
      ),
    },
    {
      title: "Delete",
      text: "Delete the server, its disk and its auto-delete IPs. Volumes stay.",
      action: <DeleteServerButton server={server} />,
    },
  ];

  return (
    <Card
      title={t("servers.dangerZone.dangerZone")}
      description={t("servers.dangerZone.eachChangeShowsIts")}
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
