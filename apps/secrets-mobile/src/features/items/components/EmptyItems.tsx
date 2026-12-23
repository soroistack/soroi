import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";

export function EmptyItems({
  searching,
  waiting,
}: {
  searching: boolean;
  waiting: boolean;
}) {
  const colors = useColors();
  return (
    <View style={styles.box}>
      <Text style={[styles.title, { color: colors.fg }]}>
        {searching
          ? "Nothing matches"
          : waiting
            ? "Waiting for a vault key"
            : "No items yet"}
      </Text>
      <Text style={[styles.body, { color: colors.fgMuted }]}>
        {searching
          ? "Search looks at names, sites, usernames and tags."
          : waiting
            ? "A member who holds the key shares it with you on their next sync."
            : "Add a login, an API key, an env file or a note."}
      </Text>
      {searching || waiting ? null : (
        <Button
          label="Add an item"
          kind="primary"
          onPress={() => router.push("/edit")}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: 32, gap: 10, alignItems: "center" },
  title: { fontFamily: fonts.semibold, fontSize: 17 },
  body: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
});
