import type { PagePlan } from "~/features/plan/plan";
import { impactAsync, ImpactFeedbackStyle } from "expo-haptics";
import { dayKey, tickedWhen } from "~/features/plan/plan";
import { editPage } from "~/features/store/db";
import { useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";

type Props = { pageId: string; plan: PagePlan; size?: number };

/** The round box of a task. A tap marks it done or open again. */
export function TaskBox({ pageId, plan, size = 22 }: Props) {
  const colors = useColors();
  const done = plan.done === true;
  return (
    <PressScale
      hitSlop={12}
      scaleTo={0.9}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={done ? "Done" : "Mark done"}
      onPress={() => {
        void impactAsync(ImpactFeedbackStyle.Light);
        const when = done
          ? plan.when
          : tickedWhen(plan.when, dayKey(new Date()));
        editPage(pageId, { plan: { when, done: !done } });
      }}
    >
      <Icon
        name={done ? "taskDone" : "task"}
        color={done ? colors.accent : colors.fgSubtle}
        size={size}
      />
    </PressScale>
  );
}
