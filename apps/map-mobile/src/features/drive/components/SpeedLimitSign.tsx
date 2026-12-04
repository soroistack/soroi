import { StyleSheet, Text, View } from "react-native";
import { fonts } from "~/features/theme/theme";

// The round Estonian speed limit sign: red ring, black number on white.
export function SpeedLimitSign({ kmh, over }: { kmh: number; over: boolean }) {
  return (
    <View style={[styles.sign, over && styles.over]}>
      <Text style={styles.text}>{kmh}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sign: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 5,
    borderColor: "#d42027",
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  over: { transform: [{ scale: 1.08 }] },
  text: {
    fontFamily: fonts.semibold,
    fontSize: 20,
    color: "#111111",
    fontVariant: ["tabular-nums"],
  },
});
