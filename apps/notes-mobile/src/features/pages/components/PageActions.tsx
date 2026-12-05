import { selectionAsync } from "expo-haptics";
import { router } from "expo-router";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

type Props = { pageId: string; onDelete: () => void };

/** Date, delete, and Done to go back to the list. Leaving the page saves it. */
export function PageActions({ pageId, onDelete }: Props) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      <PressScale
        hitSlop={10}
        onPress={() => {
          void selectionAsync();
          Keyboard.dismiss();
          router.push({ pathname: "/plan/[id]", params: { id: pageId } });
        }}
        accessibilityRole="button"
        accessibilityLabel="Date and reminder"
      >
        <Icon name="calendar" color={colors.fgMuted} />
      </PressScale>
      <PressScale
        hitSlop={10}
        onPress={onDelete}
        accessibilityRole="button"
        accessibilityLabel="Delete page"
      >
        <Icon name="trash" color={colors.fgMuted} />
      </PressScale>
      <PressScale
        hitSlop={10}
        onPress={() => {
          void selectionAsync();
          Keyboard.dismiss();
          router.back();
        }}
        accessibilityRole="button"
        accessibilityLabel="Done, back to the list"
      >
        <Text style={[styles.done, { color: colors.accent }]}>Done</Text>
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 20 },
  done: { fontFamily: fonts.semibold, fontSize: 17 },
});
