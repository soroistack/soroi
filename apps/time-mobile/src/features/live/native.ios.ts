import type { TimerProps } from "~/features/live/timer-props";
import { addDays, dayOf, dayStart, formatDay } from "~/features/clock/clock";
import TimerActivity from "~/features/live/timer-activity.ios";
import TimerWidget from "~/features/live/timer-widget.ios";

// The home and Lock Screen widget, and one Live Activity while a timer runs.
export function showNative(props: TimerProps) {
  // At midnight the widget starts a new day by itself, also when the app is closed.
  const tomorrow = addDays(dayOf(new Date()), 1);
  TimerWidget.updateTimeline([
    { date: new Date(), props },
    {
      date: dayStart(tomorrow),
      props: { ...props, day: formatDay(tomorrow), today: "0:00" },
    },
  ]);
  const [current, ...extra] = TimerActivity.getInstances();
  for (const activity of extra) void activity.end("immediate");
  if (!props.running) {
    if (current) void current.end("immediate");
    return;
  }
  if (current) void current.update(props);
  else TimerActivity.start(props, "soroitime:///");
}
