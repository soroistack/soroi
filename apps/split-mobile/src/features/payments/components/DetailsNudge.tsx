import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";

// Shown to someone who is owed money, or was asked for details, and has no way to get paid yet.
export function DetailsNudge({ text }: { text: string }) {
  const colors = useColors();
  return (
    <View style={[styles.box, { backgroundColor: colors.accentSoft }]}>
      <Text style={[styles.text, { color: colors.fg }]}>{text}</Text>
      <Button
        label="Add payment details"
        kind="primary"
        onPress={() => router.push("/payment-details")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.panel, padding: 14, gap: 12 },
  text: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
});
