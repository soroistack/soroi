import type { LinkableVolume } from "~/features/servers/server-outputs";
import { Checkbox } from "~/ui/Checkbox";

interface VolumePickerProps {
  // Unattached volumes in the server's location.
  volumes: LinkableVolume[];
  city: string;
  value: string[];
  onChange: (ids: string[]) => void;
}

export function VolumePicker({
  volumes,
  city,
  value,
  onChange,
}: VolumePickerProps) {
  if (volumes.length === 0) {
    return (
      <p className="text-fg-subtle text-sm">
        No free volume in {city}. Volumes attach only to servers in their own
        location.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {volumes.map((volume) => (
        <li
          key={volume.id}
          className="rounded-control border-line bg-raised/35 border px-3.5 py-2.5"
        >
          <Checkbox
            checked={value.includes(volume.id)}
            onCheckedChange={(checked) =>
              onChange(
                checked
                  ? [...value, volume.id]
                  : value.filter((id) => id !== volume.id),
              )
            }
            label={
              <span className="flex min-w-0 items-baseline justify-between gap-3">
                <span className="text-fg">{volume.name}</span>
                <span className="text-fg-subtle font-mono text-xs tabular-nums">
                  {volume.sizeGb} GB
                </span>
              </span>
            }
            className="w-full"
          />
        </li>
      ))}
    </ul>
  );
}
