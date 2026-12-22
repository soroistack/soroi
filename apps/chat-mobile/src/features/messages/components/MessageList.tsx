import type { ListRow } from "~/features/messages/list-rows";
import { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { MessageItem } from "~/features/messages/components/MessageItem";
import { WaitingItem } from "~/features/messages/components/WaitingItem";
import { fonts, useColors } from "~/features/theme/theme";

const NEAR_BOTTOM = 120;

/** Messages from the bottom up. Older ones load on the way up. */
export function MessageList({
  rows,
  thread,
  empty,
  loadingOlder = false,
  onOlder,
}: {
  rows: ListRow[];
  thread: string | null;
  empty: string;
  loadingOlder?: boolean;
  onOlder?: () => void;
}) {
  const colors = useColors();
  const list = useRef<FlatList<ListRow>>(null);
  const newest = rows[0];
  const waitingKey = newest?.kind === "waiting" ? newest.key : null;

  // What the person just wrote is always in view.
  useEffect(() => {
    if (waitingKey) list.current?.scrollToOffset({ offset: 0, animated: true });
  }, [waitingKey]);

  if (!rows.length)
    return (
      <View style={styles.empty}>
        <Text style={[styles.emptyText, { color: colors.fgSubtle }]}>
          {empty}
        </Text>
      </View>
    );
  return (
    <FlatList
      ref={list}
      inverted
      data={rows}
      keyExtractor={(row) => row.key}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      maintainVisibleContentPosition={{
        minIndexForVisible: 0,
        autoscrollToTopThreshold: NEAR_BOTTOM,
      }}
      onEndReached={onOlder}
      onEndReachedThreshold={1}
      ListFooterComponent={
        loadingOlder ? (
          <ActivityIndicator color={colors.fgSubtle} style={styles.loading} />
        ) : undefined
      }
      style={styles.list}
      contentContainerStyle={styles.content}
      renderItem={({ item: row }) => {
        if (row.kind === "message")
          return (
            <MessageItem
              message={row.message}
              compact={row.compact}
              newReplies={row.newReplies}
              thread={thread}
            />
          );
        if (row.kind === "waiting") return <WaitingItem item={row.item} />;
        return (
          <Text
            style={[
              styles.mark,
              { color: row.kind === "new" ? colors.accent : colors.fgSubtle },
            ]}
          >
            {row.kind === "new" ? "New" : row.label}
          </Text>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingVertical: 8 },
  loading: { paddingVertical: 16 },
  mark: {
    paddingTop: 14,
    paddingBottom: 4,
    paddingHorizontal: 14,
    fontFamily: fonts.medium,
    fontSize: 13,
    textAlign: "center",
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  emptyText: { fontFamily: fonts.body, fontSize: 15, textAlign: "center" },
});
