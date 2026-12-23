import { impactAsync, ImpactFeedbackStyle } from "expo-haptics";
import { router } from "expo-router";
import { StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createPage } from "~/features/store/db";
import { useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

export function NewPageButton() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <PressScale
      scaleTo={0.92}
      accessibilityRole="button"
      accessibilityLabel="New page"
      onPress={() => {
        void impactAsync(ImpactFeedbackStyle.Light);
        const page = createPage();
        router.push({
          pathname: "/page/[id]",
          params: { id: page.id, isNew: "1" },
        });
      }}
      style={[
        styles.button,
        {
          backgroundColor: colors.accent,
          bottom: insets.bottom + 20,
          shadowColor: colors.accent,
        },
      ]}
    >
      <Icon name="add" color={colors.accentInk} size={24} />
    </PressScale>
  );
}

const styles = StyleSheet.create({
  button: {
    position: "absolute",
    right: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
});
