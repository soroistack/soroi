import type { ReactElement } from "react";
import type { MediaItem } from "~/features/api/types";
import type { GridRow } from "~/features/library/rows";
import { useMemo } from "react";
import { router } from "expo-router";
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { todayKey } from "~/features/library/dates";
import { gridOrder, gridRows } from "~/features/library/rows";
import { PhotoTile } from "~/features/library/components/PhotoTile";
import { fonts, useColors } from "~/features/theme/theme";
import { setViewerList } from "~/features/viewer/viewer-list";

const GAP = 2;

/** The photos of a list in day sections, or in their own order without headings. */
export function PhotoGrid({
  items,
  byDay = true,
  locked = false,
  header,
  empty,
  refreshing = false,
  onRefresh,
}: {
  items: MediaItem[];
  byDay?: boolean;
  locked?: boolean;
  header?: ReactElement;
  empty?: ReactElement;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const colors = useColors();
  const { width } = useWindowDimensions();
  const columns = Math.max(3, Math.round(width / 120));
  const size = (width - GAP * (columns - 1)) / columns;
  const rows = useMemo(
    () => gridRows(items, columns, todayKey(), byDay),
    [items, columns, byDay],
  );
  const order = useMemo(() => gridOrder(rows), [rows]);

  function open(item: MediaItem) {
    setViewerList(order, locked);
    router.push({ pathname: "/photo/[id]", params: { id: item.id } });
  }

  function renderRow({ item: row }: { item: GridRow }) {
    if (row.type === "day")
      return (
        <View style={styles.day}>
          <Text style={[styles.dayLabel, { color: colors.fg }]}>
            {row.label}
          </Text>
          {row.place ? (
            <Text
              numberOfLines={1}
              style={[styles.place, { color: colors.fgSubtle }]}
            >
              {row.place}
            </Text>
          ) : null}
        </View>
      );
    return (
      <View style={[styles.tiles, { marginBottom: GAP }]}>
        {row.items.map((item) => (
          <PhotoTile
            key={item.id}
            item={item}
            size={size}
            locked={locked}
            onPress={() => open(item)}
          />
        ))}
      </View>
    );
  }

  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row.key}
      renderItem={renderRow}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      initialNumToRender={12}
      windowSize={9}
      removeClippedSubviews
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.fgMuted}
          />
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  day: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 18,
    paddingBottom: 8,
  },
  dayLabel: { fontFamily: fonts.semibold, fontSize: 15 },
  place: { flexShrink: 1, fontFamily: fonts.body, fontSize: 13 },
  tiles: { flexDirection: "row", gap: GAP },
});
