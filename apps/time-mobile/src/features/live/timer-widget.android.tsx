import type { WidgetEnvironment } from "expo-widgets";
import type { TimerProps } from "~/features/live/timer-props";
import { Column, Text } from "@expo/ui/jetpack-compose";
import {
  background,
  fillMaxSize,
  paddingAll,
} from "@expo/ui/jetpack-compose/modifiers";
import { createWidget } from "expo-widgets";

// Runs in the widget runtime: no imports or values from outside the function reach it.
// Android widgets cannot count up, so the widget shows when the timer started. They also cannot
// change at midnight by themselves, so the hours carry their date.
const TimerWidget = (props: TimerProps, environment: WidgetEnvironment) => {
  "widget";
  const dark = environment.colorScheme === "dark";
  const fg = dark ? "#e0def4" : "#575279";
  const muted = dark ? "#908caa" : "#797593";
  const accent = dark ? "#9ccfd8" : "#286983";
  return (
    <Column
      modifiers={[
        fillMaxSize(),
        background(dark ? "#191724" : "#faf4ed"),
        paddingAll(12),
      ]}
    >
      <Text color={props.running ? accent : muted} style={{ fontSize: 12 }}>
        {props.running
          ? `Running since ${props.since}`
          : `${props.day}: ${props.today}`}
      </Text>
      <Text color={fg} maxLines={1} style={{ fontSize: 16, fontWeight: "600" }}>
        {props.running ? props.title : "No timer running"}
      </Text>
      {props.detail ? (
        <Text color={muted} maxLines={1} style={{ fontSize: 12 }}>
          {props.detail}
        </Text>
      ) : null}
    </Column>
  );
};

export default createWidget("TimerWidget", TimerWidget, {
  running: false,
  id: "",
  title: "",
  detail: "",
  startedAt: 0,
  since: "",
  day: "Today",
  today: "0:00",
});
