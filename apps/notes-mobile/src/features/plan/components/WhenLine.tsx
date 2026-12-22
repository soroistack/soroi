import type { PageWhen } from "~/features/plan/plan";
import { StyleSheet, Text, View } from "react-native";
import { isPast, whenLabel } from "~/features/plan/plan";
import { fonts, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

/** "Today, 09:30" with a bell when a reminder is set. Past dates are grey. */
export function WhenLine({ when }: { when: PageWhen }) {
  const colors = useColors();
  const color = isPast(when) ? colors.fgSubtle : colors.accent;
  return (
    <View style={styles.row}>
      <Icon name="calendar" color={color} size={14} />
      <Text style={[styles.text, { color }]}>{whenLabel(when)}</Text>
      {when.remind !== null ? (
        <Icon name="bell" color={color} size={14} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  text: { fontFamily: fonts.medium, fontSize: 13 },
});
