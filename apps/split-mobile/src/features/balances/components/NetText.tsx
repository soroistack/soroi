import type { StyleProp, TextStyle } from "react-native";
import { StyleSheet, Text } from "react-native";
import { formatMoney } from "~/features/money/amount";
import { fonts, useColors } from "~/features/theme/theme";

// "You are owed €12.00" in green, "You owe €4.50" in red, or "You are even".
export function NetText({
  net,
  currency,
  style,
}: {
  net: number;
  currency: string;
  style?: StyleProp<TextStyle>;
}) {
  const colors = useColors();
  if (net === 0)
    return (
      <Text style={[styles.text, { color: colors.fgSubtle }, style]}>
        You are even
      </Text>
    );
  const color = net > 0 ? colors.add : colors.del;
  return (
    <Text style={[styles.text, { color }, style]}>
      {net > 0 ? "You are owed " : "You owe "}
      <Text style={styles.amount}>{formatMoney(Math.abs(net), currency)}</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.body, fontSize: 15 },
  amount: { fontFamily: fonts.semibold, fontVariant: ["tabular-nums"] },
});
