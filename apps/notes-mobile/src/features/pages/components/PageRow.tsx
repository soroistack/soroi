import type { PageSummary } from "~/features/store/db";
import {
  impactAsync,
  ImpactFeedbackStyle,
  notificationAsync,
  NotificationFeedbackType,
} from "expo-haptics";
import { router } from "expo-router";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import Swipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { DeleteAction } from "~/features/pages/components/DeleteAction";
import { when } from "~/features/pages/when";
import { TaskBox } from "~/features/plan/components/TaskBox";
import { WhenLine } from "~/features/plan/components/WhenLine";
import { deletePage } from "~/features/store/db";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

type Props = { page: PageSummary; showUnsynced: boolean };

export function PageRow({ page, showUnsynced }: Props) {
  const colors = useColors();
  const plan = page.plan;
  const done = plan?.done === true;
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
      containerStyle={styles.swipe}
      renderRightActions={(progress) => <DeleteAction progress={progress} />}
    >
      <PressScale
        onPress={() => {
          Keyboard.dismiss();
          router.push({ pathname: "/page/[id]", params: { id: page.id } });
        }}
        style={[styles.row, { backgroundColor: colors.surface }]}
        accessibilityRole="button"
        accessibilityLabel={page.title || "Untitled"}
      >
        <View style={styles.top}>
          {plan && plan.done !== null ? (
            <TaskBox pageId={page.id} plan={plan} size={20} />
          ) : null}
          <Text
            numberOfLines={1}
            style={[
              styles.title,
              { color: page.title && !done ? colors.fg : colors.fgSubtle },
              done && styles.done,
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
        {plan?.when ? <WhenLine when={plan.when} /> : null}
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
  swipe: {
    marginHorizontal: 16,
    borderRadius: radius.panel,
    overflow: "hidden",
  },
  row: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: radius.panel,
    gap: 4,
  },
  top: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flex: 1, fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  time: { fontFamily: fonts.body, fontSize: 13, fontVariant: ["tabular-nums"] },
  done: { textDecorationLine: "line-through" },
  dot: { width: 6, height: 6, borderRadius: 3 },
  excerpt: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
});
