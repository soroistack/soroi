import { useT } from "~/features/i18n/use-t";
import { OptionTile } from "~/features/servers/components/OptionTile";

interface DiskChoiceProps {
  currentType: string;
  currentDiskGb: number;
  targetDiskGb: number;
  upgradeDisk: boolean;
  onChange: (upgradeDisk: boolean) => void;
}

// A bigger type includes a bigger disk at the same price. A disk cannot shrink, so taking it
// rules out going back to the current type later.
export function DiskChoice({
  currentType,
  currentDiskGb,
  targetDiskGb,
  upgradeDisk,
  onChange,
}: DiskChoiceProps) {
  const t = useT();
  const type = currentType.toUpperCase();
  return (
    <div
      role="radiogroup"
      aria-label={t("servers.diskChoice.disk")}
      className="flex flex-col gap-2"
    >
      <OptionTile selected={upgradeDisk} onSelect={() => onChange(true)}>
        <span className="text-fg text-sm font-medium">
          {t("servers.diskChoice.cpuMemoryAndDisk")}
        </span>
        <span className="text-fg-muted text-xs">
          {t("servers.diskChoice.growTheDiskTo", { targetDiskGb, type })}
        </span>
      </OptionTile>
      <OptionTile selected={!upgradeDisk} onSelect={() => onChange(false)}>
        <span className="text-fg text-sm font-medium">
          {t("servers.diskChoice.cpuAndMemoryOnly")}
        </span>
        <span className="text-fg-muted text-xs">
          {t("servers.diskChoice.keepTheGbDisk", { currentDiskGb, type })}
        </span>
      </OptionTile>
    </div>
  );
}
