import type { VolumeDetail } from "~/features/volumes/volume-types";
import { Card } from "~/ui/Card";
import { CopyButton } from "~/ui/CopyButton";

export function MountInstructions({ volume }: { volume: VolumeDetail }) {
  return (
    <Card
      brackets
      title="Mount on Linux"
      description={
        volume.format === null
          ? "The volume is unformatted. The first command formats it as ext4 and erases it. Run these as root on the server."
          : "Run these as root on the server. The fstab line mounts the volume again after a reboot."
      }
    >
      <div className="flex flex-col gap-3">
        <div className="border-line bg-raised/40 rounded-control flex items-center justify-between gap-2 border px-3 py-2">
          <code className="text-fg min-w-0 truncate font-mono text-sm">
            {volume.linuxDevice}
          </code>
          <CopyButton value={volume.linuxDevice} label="device path" />
        </div>
        <div className="border-line bg-raised/40 rounded-control relative border">
          <pre className="text-fg overflow-x-auto px-3 py-2.5 pr-11 font-mono text-[0.8125rem] leading-relaxed">
            {volume.mount.commands}
          </pre>
          <CopyButton
            value={volume.mount.commands}
            label="mount commands"
            className="absolute top-2 right-2"
          />
        </div>
      </div>
    </Card>
  );
}
