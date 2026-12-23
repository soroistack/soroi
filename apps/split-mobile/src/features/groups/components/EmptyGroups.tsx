import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";

export function EmptyGroups() {
  const colors = useColors();
  return (
    <View style={styles.empty}>
      <Text style={[styles.title, { color: colors.fg }]}>No groups yet</Text>
      <Text style={[styles.body, { color: colors.fgMuted }]}>
        A group is a trip, a flat or a team: the people who share costs.
      </Text>
      <Button
        label="New group"
        kind="primary"
        onPress={() => router.push("/new-group")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { paddingTop: 48, gap: 12 },
  title: { fontFamily: fonts.semibold, fontSize: 20 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
});
