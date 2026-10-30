import type { LinkablePlacementGroup } from "~/features/servers/server-outputs";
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
  return (
    <label className="flex flex-col gap-1.5 sm:max-w-xs">
      <span className="text-fg-muted text-sm">Placement group</span>
      <Select
        items={[
          { value: NONE, label: "None" },
          ...groups.map((group) => ({
            value: group.id,
            label: group.name,
            detail: `${group.serverCount} ${group.serverCount === 1 ? "server" : "servers"}`,
          })),
        ]}
        value={value ?? NONE}
        onValueChange={(next) => onChange(next === NONE ? null : next)}
      />
    </label>
  );
}
