import { StyleSheet, Text, View } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";

/** How many messages are new. In the accent colour when some of them are for you. */
export function UnreadBadge({
  count,
  notices,
}: {
  count: number;
  notices: number;
}) {
  const colors = useColors();
  const shown = notices || count;
  if (!shown) return null;
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: notices ? colors.accent : colors.raised },
      ]}
    >
      <Text
        style={[
          styles.text,
          { color: notices ? colors.accentInk : colors.fgMuted },
        ]}
      >
        {shown > 99 ? "99+" : shown}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    minWidth: 24,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: radius.chip,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { fontFamily: fonts.monoMedium, fontSize: 12 },
});
