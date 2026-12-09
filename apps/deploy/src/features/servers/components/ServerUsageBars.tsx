import type { serverLoad } from "~/features/servers/server-load";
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
  return (
    <div className="flex items-center gap-2">
      <span className="text-fg-subtle w-7 text-xs leading-none">{name}</span>
      <Meter
        value={percent}
        label={`${name} ${Math.round(percent)}% used`}
        tone={tone}
        className="h-1 flex-1"
      />
    </div>
  );
}

export function ServerUsageBars({ load }: { load: ServerLoad }) {
  const { cpu, memory, disk } = load;
  return (
    <Tooltip
      content={
        <span className="flex flex-col gap-0.5 font-mono tabular-nums">
          <span>CPU {cpu.label}</span>
          {memory ? (
            <span>
              Memory {memory.label} · {Math.round(memory.percent)}%
            </span>
          ) : null}
          {disk ? (
            <span className={DISK_TONE_TEXT[disk.tone]}>
              Disk {disk.label} · {Math.round(disk.percent)}% ·{" "}
              {formatMemoryGb(disk.freeBytes)} GB free
            </span>
          ) : null}
        </span>
      }
    >
      <div className="flex w-28 flex-col gap-1.5 py-1">
        <UsageRow name="CPU" percent={cpu.percent} />
        {memory ? <UsageRow name="Mem" percent={memory.percent} /> : null}
        {disk ? (
          <UsageRow
            name="Disk"
            percent={disk.percent}
            tone={DISK_TONE_BAR[disk.tone]}
          />
        ) : null}
      </div>
    </Tooltip>
  );
}
