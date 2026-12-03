import type { PageSummary } from "~/features/store/db";
import {
  impactAsync,
  ImpactFeedbackStyle,
  notificationAsync,
  NotificationFeedbackType,
} from "expo-haptics";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import Swipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { when } from "~/features/pages/when";
import { deletePage } from "~/features/store/db";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

type Props = { page: PageSummary; showUnsynced: boolean };

export function PageRow({ page, showUnsynced }: Props) {
  const colors = useColors();
  return (
    <Swipeable
      friction={1.6}
      rightThreshold={72}
      overshootRight={false}
      onSwipeableWillOpen={() => void impactAsync(ImpactFeedbackStyle.Medium)}
      onSwipeableOpen={() => {
        void notificationAsync(NotificationFeedbackType.Success);
        deletePage(page.id);
      }}
      renderRightActions={() => (
        <View style={[styles.delete, { backgroundColor: colors.danger }]}>
          <Icon name="trash" color="#ffffff" />
        </View>
      )}
    >
      <PressScale
        onPress={() =>
          router.push({ pathname: "/page/[id]", params: { id: page.id } })
        }
        style={[
          styles.row,
          { backgroundColor: colors.surface, borderColor: colors.line },
        ]}
        accessibilityRole="button"
        accessibilityLabel={page.title || "Untitled"}
      >
        <View style={styles.top}>
          <Text
            numberOfLines={1}
            style={[
              styles.title,
              { color: page.title ? colors.fg : colors.fgSubtle },
            ]}
          >
            {page.title || "Untitled"}
          </Text>
          {showUnsynced && page.dirty ? (
            <View
              style={[styles.dot, { backgroundColor: colors.accent }]}
              accessibilityLabel="Not synced yet"
            />
          ) : null}
          <Text style={[styles.time, { color: colors.fgSubtle }]}>
            {when(page.updatedAt)}
          </Text>
        </View>
        {page.excerpt ? (
          <Text
            numberOfLines={2}
            style={[styles.excerpt, { color: colors.fgMuted }]}
          >
            {page.excerpt}
          </Text>
        ) : null}
      </PressScale>
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  row: {
    marginHorizontal: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: radius.panel,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  top: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flex: 1, fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  time: { fontFamily: fonts.body, fontSize: 13, fontVariant: ["tabular-nums"] },
  dot: { width: 6, height: 6, borderRadius: 3 },
  excerpt: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  delete: {
    width: 88,
    marginRight: 16,
    marginLeft: -8,
    borderRadius: radius.panel,
    alignItems: "center",
    justifyContent: "center",
  },
});
