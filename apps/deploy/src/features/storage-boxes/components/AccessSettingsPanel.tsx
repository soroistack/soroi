import type { StorageBoxDetailData } from "~/features/storage-boxes/storage-box-types";
import type { AccessKey } from "~/features/storage-boxes/storage-boxes";
import {
  ACCESS_KEYS,
  ACCESS_LABELS,
} from "~/features/storage-boxes/storage-boxes";
import { GlassPanel } from "~/ui/GlassPanel";
import { Switch } from "~/ui/Switch";

interface AccessSettingsPanelProps {
  access: StorageBoxDetailData["access"];
  disabled: boolean;
  onChange: (key: AccessKey, enabled: boolean) => void;
}

export function AccessSettingsPanel({
  access,
  disabled,
  onChange,
}: AccessSettingsPanelProps) {
  return (
    <GlassPanel className="flex flex-col gap-3 p-4 sm:p-5">
      <h2 className="font-display text-lg font-medium tracking-tight">
        Access
      </h2>
      {ACCESS_KEYS.map((key) => (
        <Switch
          key={key}
          label={ACCESS_LABELS[key]}
          checked={access[key]}
          disabled={disabled}
          onCheckedChange={(checked) => onChange(key, checked)}
        />
      ))}
    </GlassPanel>
  );
}
