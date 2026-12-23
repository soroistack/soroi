import type { TimerProps } from "~/features/live/timer-props";
import TimerWidget from "~/features/live/timer-widget.android";

// The home screen widget. The ongoing notification comes from `surfaces.ts`, also in Expo Go.
export function showNative(props: TimerProps) {
  TimerWidget.updateSnapshot(props);
}
