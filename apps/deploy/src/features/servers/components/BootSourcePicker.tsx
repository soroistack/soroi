import type { BootSource } from "~/features/servers/boot-source";
import type {
  BootSnapshot,
  CreateOptionsData,
} from "~/features/servers/server-outputs";
import { useT } from "~/features/i18n/use-t";
import { snapshotMismatch } from "~/features/servers/boot-source";
import { ImagePicker } from "~/features/servers/components/ImagePicker";
import { OptionTile } from "~/features/servers/components/OptionTile";
import { Tabs } from "~/ui/Tabs";

interface BootSourcePickerProps {
  images: CreateOptionsData["images"];
  snapshots: BootSnapshot[];
  architecture: "x86" | "arm";
  diskGb: number | null;
  value: BootSource;
  // The last OS image picked, so switching tabs keeps it.
  image: string | null;
  onChange: (next: BootSource) => void;
}

export function BootSourcePicker({
  images,
  snapshots,
  architecture,
  diskGb,
  value,
  image,
  onChange,
}: BootSourcePickerProps) {
  const t = useT();
  return (
    <Tabs
      value={value.kind}
      onValueChange={(kind) =>
        onChange(
          kind === "image"
            ? { kind: "image", image }
            : { kind: "snapshot", snapshotId: null },
        )
      }
      tabs={[
        {
          value: "image",
          label: t("servers.bootSourcePicker.operatingSystem"),
          content: (
            <ImagePicker
              images={images}
              architecture={architecture}
              value={value.kind === "image" ? value.image : image}
              onChange={(name) => onChange({ kind: "image", image: name })}
            />
          ),
        },
        {
          value: "snapshot",
          label: t("servers.bootSourcePicker.snapshotCount", {
            count: snapshots.length,
          }),
          content:
            snapshots.length === 0 ? (
              <p className="text-fg-subtle text-sm">
                {t("servers.bootSourcePicker.noSnapshotsYetTake")}
              </p>
            ) : (
              <div
                role="radiogroup"
                aria-label={t("servers.bootSourcePicker.snapshot")}
                className="grid gap-2.5 sm:grid-cols-2"
              >
                {snapshots.map((snapshot) => {
                  const mismatch = snapshotMismatch(
                    snapshot,
                    architecture,
                    diskGb,
                  );
                  return (
                    <OptionTile
                      key={snapshot.id}
                      selected={
                        value.kind === "snapshot" &&
                        value.snapshotId === snapshot.id
                      }
                      disabled={mismatch !== null}
                      disabledReason={mismatch ?? undefined}
                      onSelect={() =>
                        onChange({ kind: "snapshot", snapshotId: snapshot.id })
                      }
                    >
                      <span className="text-fg truncate text-sm">
                        {snapshot.name}
                      </span>
                      <span className="text-fg-subtle font-mono text-xs tabular-nums">
                        {t("servers.bootSourcePicker.gbDisk", {
                          diskSizeGb: snapshot.diskSizeGb,
                          architecture: snapshot.architecture,
                        })}
                      </span>
                      {mismatch ? (
                        <span className="text-fg-subtle text-xs">
                          {mismatch}
                        </span>
                      ) : null}
                    </OptionTile>
                  );
                })}
              </div>
            ),
        },
      ]}
    />
  );
}
