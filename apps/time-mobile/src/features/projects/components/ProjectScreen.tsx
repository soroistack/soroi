import { useState } from "react";
import { selectionAsync } from "expo-haptics";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ProjectLabel } from "~/features/projects/components/ProjectLabel";
import { answerPick, pickedProject } from "~/features/projects/pick";
import { useData } from "~/features/sync/data";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Field } from "~/features/ui/components/Field";
import { Icon } from "~/features/ui/components/Icon";

/** The project sheet: search by project or client, or pick no project. */
export function ProjectScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { projects } = useData();
  const [query, setQuery] = useState("");
  const current = pickedProject();
  const words = query.trim().toLowerCase();
  const rows = [
    null,
    ...projects
      .filter((item) => !item.archived)
      .filter(
        (item) =>
          !words ||
          `${item.name} ${item.client ?? ""}`.toLowerCase().includes(words),
      )
      .sort((a, b) =>
        `${a.client ?? ""} ${a.name}`.localeCompare(
          `${b.client ?? ""} ${b.name}`,
        ),
      ),
  ];

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <Text style={[styles.title, { color: colors.fg }]}>Project</Text>
      <View style={styles.search}>
        <Field
          value={query}
          onChangeText={setQuery}
          placeholder="Search projects and clients"
          autoCorrect={false}
          returnKeyType="search"
        />
      </View>
      <FlatList
        data={rows}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => item?.id ?? "none"}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const on = (item?.id ?? null) === current;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => {
                void selectionAsync();
                answerPick(item?.id ?? null);
              }}
              style={({ pressed }) => [
                styles.row,
                on && { backgroundColor: colors.selected },
                pressed && { backgroundColor: colors.pressed },
              ]}
            >
              <ProjectLabel project={item} size={16} />
              {on ? (
                <Icon name="check" color={colors.accent} size={18} />
              ) : null}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: 20 },
  title: { fontFamily: fonts.semibold, fontSize: 20, paddingHorizontal: 16 },
  search: { padding: 16, paddingBottom: 8 },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 10,
    marginHorizontal: -10,
    borderRadius: radius.control,
  },
});
