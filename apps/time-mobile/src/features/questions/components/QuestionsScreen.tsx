import { router } from "expo-router";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { questionSubject } from "~/features/questions/subject";
import { useData } from "~/features/sync/data";
import { sync } from "~/features/sync/engine";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Dot } from "~/features/ui/components/Dot";

/** Questions an admin asked about the person's hours, open ones first. Admins also see the ones they asked. */
export function QuestionsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { questions, people, user } = useData();
  const name = (id: string) =>
    id === user?.id
      ? "You"
      : (people.find((p) => p.id === id)?.name ?? "Someone");
  const sorted = [...questions].sort(
    (a, b) =>
      Number(a.status === "resolved") - Number(b.status === "resolved") ||
      Date.parse(b.activityAt) - Date.parse(a.activityAt),
  );

  return (
    <FlatList
      data={sorted}
      keyExtractor={(item) => item.id}
      contentContainerStyle={[
        styles.list,
        { paddingBottom: insets.bottom + 24 },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={false}
          onRefresh={() => void sync()}
          tintColor={colors.accent}
        />
      }
      ListEmptyComponent={
        <Text style={[styles.empty, { color: colors.fgSubtle }]}>
          No questions about your hours. When an admin asks one, it shows here.
        </Text>
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({ pathname: "/question/[id]", params: { id: item.id } })
          }
          style={({ pressed }) => [
            styles.row,
            pressed && { backgroundColor: colors.pressed },
          ]}
        >
          <View style={styles.head}>
            {item.unread ? <Dot color={colors.del} /> : null}
            <Text
              numberOfLines={1}
              style={[styles.subject, { color: colors.fg }]}
            >
              {questionSubject(item)}
            </Text>
            <Text
              style={[
                styles.status,
                {
                  color:
                    item.status === "open" ? colors.accent : colors.fgSubtle,
                },
              ]}
            >
              {item.status === "open" ? "Open" : "Resolved"}
            </Text>
          </View>
          <Text
            numberOfLines={2}
            style={[styles.body, { color: colors.fgMuted }]}
          >
            {item.personId === user?.id ? "" : `About ${name(item.personId)}: `}
            {item.firstMessage}
          </Text>
          <Text style={[styles.meta, { color: colors.fgSubtle }]}>
            {name(item.askedBy)} asked · {item.messages}{" "}
            {item.messages === 1 ? "message" : "messages"}
          </Text>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 4 },
  empty: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    paddingTop: 24,
    textAlign: "center",
  },
  row: {
    gap: 4,
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginHorizontal: -10,
    borderRadius: radius.control,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  subject: { flex: 1, fontFamily: fonts.medium, fontSize: 16 },
  status: { fontFamily: fonts.medium, fontSize: 12 },
  body: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  meta: { fontFamily: fonts.body, fontSize: 12 },
});
