import { router } from "expo-router";
import { FlatList, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChatRow } from "~/features/channels/components/ChatRow";
import { useChat } from "~/features/chat/store";
import { ScreenHeader } from "~/features/shell/components/ScreenHeader";
import { ConnectionNote } from "~/features/sync/components/ConnectionNote";
import { useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

/** Every channel of the workspace. A tap opens it, also before joining. */
export function BrowseScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const channels = useChat((state) => state.channels);
  const reads = useChat((state) => state.reads);
  const rows = Object.values(channels)
    .filter((channel) => channel.kind === "channel" && !channel.archivedAt)
    .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
  return (
    <>
      <ScreenHeader title="All channels" />
      <ConnectionNote />
      <FlatList
        data={rows}
        keyExtractor={(channel) => channel.id}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: insets.bottom + 24 },
        ]}
        renderItem={({ item }) => (
          <ChatRow
            leading={<Icon name="hash" color={colors.fgSubtle} size={20} />}
            name={item.name ?? ""}
            detail={item.topic}
            stamp={item.id in reads ? "Joined" : undefined}
            onPress={() =>
              router.push({ pathname: "/c/[id]", params: { id: item.id } })
            }
          />
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({ list: { paddingHorizontal: 4 } });
