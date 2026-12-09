import type { serverLoad } from "~/features/servers/server-load";
import { useT } from "~/features/i18n/use-t";
import {
  DISK_TONE_BAR,
  DISK_TONE_TEXT,
} from "~/features/servers/components/DiskUsageBar";
import { formatMemoryGb } from "~/features/servers/format-metrics";
import { Meter } from "~/ui/Meter";
import { Tooltip } from "~/ui/Tooltip";

type ServerLoad = NonNullable<ReturnType<typeof serverLoad>>;

interface UsageRowProps {
  name: string;
  percent: number;
  tone?: "ion" | "flare" | "danger";
}

function UsageRow({ name, percent, tone }: UsageRowProps) {
  const t = useT();
  return (
    <div className="flex items-center gap-2">
      <span className="text-fg-subtle w-7 text-xs leading-none">{name}</span>
      <Meter
        value={percent}
        label={t("servers.serverUsageBars.used", {
          name,
          percent: Math.round(percent),
        })}
        tone={tone}
        className="h-1 flex-1"
      />
    </div>
  );
}

export function ServerUsageBars({ load }: { load: ServerLoad }) {
  const t = useT();
  const { cpu, memory, disk } = load;
  return (
    <Tooltip
      content={
        <span className="flex flex-col gap-0.5 font-mono tabular-nums">
          <span>{t("servers.serverUsageBars.cpu", { label: cpu.label })}</span>
          {memory ? (
            <span>
              {t("servers.serverUsageBars.memory", {
                label: memory.label,
                round: Math.round(memory.percent),
              })}
            </span>
          ) : null}
          {disk ? (
            <span className={DISK_TONE_TEXT[disk.tone]}>
              {t("servers.serverUsageBars.diskGbFree", {
                label: disk.label,
                round: Math.round(disk.percent),
                memoryGb: formatMemoryGb(disk.freeBytes),
              })}
            </span>
          ) : null}
        </span>
      }
    >
      <div className="flex w-28 flex-col gap-1.5 py-1">
        <UsageRow
          name={t("servers.serverUsageBars.cpu2")}
          percent={cpu.percent}
        />
        {memory ? (
          <UsageRow
            name={t("servers.serverUsageBars.mem")}
            percent={memory.percent}
          />
        ) : null}
        {disk ? (
          <UsageRow
            name={t("servers.serverUsageBars.disk")}
            percent={disk.percent}
            tone={DISK_TONE_BAR[disk.tone]}
          />
        ) : null}
      </div>
    </Tooltip>
  );
}
