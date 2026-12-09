import type { LinkablePlacementGroup } from "~/features/servers/server-outputs";
import { useT } from "~/features/i18n/use-t";
import { Select } from "~/ui/Select";

const NONE = "none";

interface PlacementGroupPickerProps {
  groups: LinkablePlacementGroup[];
  value: string | null;
  onChange: (groupId: string | null) => void;
}

export function PlacementGroupPicker({
  groups,
  value,
  onChange,
}: PlacementGroupPickerProps) {
  const t = useT();
  return (
    <label className="flex flex-col gap-1.5 sm:max-w-xs">
      <span className="text-fg-muted text-sm">
        {t("servers.placementGroupPicker.placementGroup")}
      </span>
      <Select
        items={[
          { value: NONE, label: t("servers.placementGroupPicker.none") },
          ...groups.map((group) => ({
            value: group.id,
            label: group.name,
            detail: t("counts.servers", { count: group.serverCount }),
          })),
        ]}
        value={value ?? NONE}
        onValueChange={(next) => onChange(next === NONE ? null : next)}
      />
    </label>
  );
}
