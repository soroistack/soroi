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
  const type = currentType.toUpperCase();
  return (
    <div role="radiogroup" aria-label="Disk" className="flex flex-col gap-2">
      <OptionTile selected={upgradeDisk} onSelect={() => onChange(true)}>
        <span className="text-fg text-sm font-medium">
          CPU, memory and disk
        </span>
        <span className="text-fg-muted text-xs">
          Grow the disk to {targetDiskGb} GB at no extra cost. You cannot go
          back to {type} or any type with a smaller disk.
        </span>
      </OptionTile>
      <OptionTile selected={!upgradeDisk} onSelect={() => onChange(false)}>
        <span className="text-fg text-sm font-medium">CPU and memory only</span>
        <span className="text-fg-muted text-xs">
          Keep the {currentDiskGb} GB disk. You can size back down to {type}{" "}
          later.
        </span>
      </OptionTile>
    </div>
  );
}
