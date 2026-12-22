import type { PagePlan } from "~/features/plan/plan";
import { selectionAsync } from "expo-haptics";
import { router } from "expo-router";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import { TaskBox } from "~/features/plan/components/TaskBox";
import { WhenLine } from "~/features/plan/components/WhenLine";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

type Props = { pageId: string; plan: PagePlan };

/** The task box and the date above the page. A tap on the date opens the date sheet. */
export function PlanBar({ pageId, plan }: Props) {
  const colors = useColors();
  return (
    <View style={styles.bar}>
      {plan.done !== null ? (
        <View style={styles.task}>
          <TaskBox pageId={pageId} plan={plan} />
          <Text style={[styles.label, { color: colors.fgMuted }]}>
            {plan.done ? "Done" : "Task"}
          </Text>
        </View>
      ) : null}
      {plan.when ? (
        <PressScale
          accessibilityRole="button"
          accessibilityLabel="Change the date"
          onPress={() => {
            void selectionAsync();
            Keyboard.dismiss();
            router.push({ pathname: "/plan/[id]", params: { id: pageId } });
          }}
          style={[styles.chip, { backgroundColor: colors.accentSoft }]}
        >
          <WhenLine when={plan.when} />
        </PressScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  task: { flexDirection: "row", alignItems: "center", gap: 6 },
  label: { fontFamily: fonts.medium, fontSize: 14 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.control,
  },
});
