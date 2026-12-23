import { router } from "expo-router";
import { useSyncState } from "~/features/sync/sync-state";
import { useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

/** Opens Settings. The icon shows whether pages sync with Soroi. */
export function AccountButton() {
  const colors = useColors();
  const sync = useSyncState();
  const icon = !sync.account ? "settings" : sync.error ? "cloudOff" : "cloud";
  return (
    <PressScale
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Settings"
      onPress={() => router.push("/settings")}
    >
      <Icon name={icon} color={sync.error ? colors.danger : colors.accent} />
    </PressScale>
  );
}
