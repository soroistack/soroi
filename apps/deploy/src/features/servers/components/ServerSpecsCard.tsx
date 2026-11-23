import type { ServerDetailData } from "~/features/servers/server-outputs";
import { BackupsToggle } from "~/features/servers/components/BackupsToggle";
import { Card } from "~/ui/Card";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

interface ServerSpecsCardProps {
  server: ServerDetailData;
  onPlanStarted: (planId: string) => void;
}

export function ServerSpecsCard({
  server,
  onPlanStarted,
}: ServerSpecsCardProps) {
  const type = server.serverType;
  // The agent of an own server reports memory and disk. Until then they are unknown.
  const size = (value: number, unit: string) =>
    value > 0 ? `${value} ${unit}` : "Not reported yet";
  const rows = [
    {
      label: "Type",
      value: server.own ? "Your server" : type.name.toUpperCase(),
      mono: !server.own,
    },
    ...(server.own
      ? []
      : [{ label: "vCPU", value: String(type.cores), mono: true }]),
    { label: "Memory", value: size(type.memoryGb, "GB"), mono: true },
    { label: "Disk", value: size(server.primaryDiskGb, "GB"), mono: true },
    {
      label: "Architecture",
      value: type.architecture === "arm" ? "Arm64" : "x86",
      mono: false,
    },
    {
      label: "Image",
      value: server.image?.name ?? "Custom image",
      mono: true,
    },
    {
      label: "Created",
      value: `${dateFormat.format(server.createdAt)} UTC`,
      mono: true,
    },
  ];

  return (
    <Card title="Specs">
      <dl className="flex flex-col gap-2 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-4">
            <dt className="text-fg-subtle">{row.label}</dt>
            <dd
              className={
                row.mono ? "text-fg font-mono tabular-nums" : "text-fg"
              }
            >
              {row.value}
            </dd>
          </div>
        ))}
        {server.own ? null : (
          <div className="border-line mt-1 flex items-center justify-between gap-4 border-t pt-3">
            <dt className="flex flex-col">
              <span className="text-fg">Daily backups</span>
              <span className="text-fg-subtle text-xs">
                {server.backupWindow
                  ? `Window ${server.backupWindow} UTC`
                  : "Off"}
              </span>
            </dt>
            <dd>
              <BackupsToggle server={server} onPlanStarted={onPlanStarted} />
            </dd>
          </div>
        )}
      </dl>
    </Card>
  );
}
