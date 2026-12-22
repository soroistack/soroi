import { useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

export function ClearButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <PressScale
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
    >
      <Icon name="clear" color={colors.fgSubtle} size={20} />
    </PressScale>
  );
}
