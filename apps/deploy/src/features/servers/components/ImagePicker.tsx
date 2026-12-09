import type { CreateOptionsData } from "~/features/servers/server-outputs";
import { useT } from "~/features/i18n/use-t";
import { OptionTile } from "~/features/servers/components/OptionTile";
import { Select } from "~/ui/Select";

interface ImagePickerProps {
  images: CreateOptionsData["images"];
  architecture: "x86" | "arm";
  value: string | null;
  onChange: (name: string) => void;
}

export function ImagePicker({
  images,
  architecture,
  value,
  onChange,
}: ImagePickerProps) {
  const t = useT();
  const systems = images
    .map((group) => ({
      ...group,
      versions: group.versions.filter((version) =>
        version.architectures.includes(architecture),
      ),
    }))
    .filter((group) => group.versions.length > 0);
  const selected = systems.find((group) =>
    group.versions.some((version) => version.name === value),
  );

  return (
    <div className="flex flex-col gap-4">
      <div
        role="radiogroup"
        aria-label={t("servers.imagePicker.operatingSystem")}
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
      >
        {systems.map((group) => (
          <OptionTile
            key={group.flavor}
            selected={group.flavor === selected?.flavor}
            onSelect={() => {
              const latest = group.versions[0];
              if (latest) onChange(latest.name);
            }}
          >
            <span className="text-fg text-sm">{group.label}</span>
            <span className="text-fg-subtle font-mono text-xs">
              {group.versions.length}{" "}
              {group.versions.length === 1 ? "version" : "versions"}
            </span>
          </OptionTile>
        ))}
      </div>
      {selected ? (
        <label className="flex flex-col gap-1.5 sm:max-w-xs">
          <span className="text-fg-muted text-sm">
            {t("servers.imagePicker.version")}
          </span>
          <Select
            items={selected.versions.map((version) => ({
              value: version.name,
              label: version.description,
              detail: version.name,
            }))}
            value={value}
            onValueChange={onChange}
          />
        </label>
      ) : null}
    </div>
  );
}
