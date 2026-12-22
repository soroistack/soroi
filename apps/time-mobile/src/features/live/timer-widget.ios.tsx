import type { WidgetEnvironment } from "expo-widgets";
import type { TimerProps } from "~/features/live/timer-props";
import { HStack, Text, VStack } from "@expo/ui/swift-ui";
import {
  containerBackground,
  font,
  foregroundStyle,
  lineLimit,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget } from "expo-widgets";

// Runs in the widget runtime: no imports or values from outside the function reach it.
const TimerWidget = (props: TimerProps, environment: WidgetEnvironment) => {
  "widget";
  const dark = environment.colorScheme === "dark";
  const canvas = dark ? "#191724" : "#faf4ed";
  const fg = dark ? "#e0def4" : "#575279";
  const muted = dark ? "#908caa" : "#797593";
  const accent = dark ? "#9ccfd8" : "#286983";
  if (environment.widgetFamily === "accessoryInline") {
    return (
      <Text modifiers={[widgetURL("soroitime:///")]}>
        {props.running ? props.title : `Today ${props.today}`}
      </Text>
    );
  }
  return (
    <VStack
      alignment="leading"
      spacing={4}
      modifiers={[
        containerBackground(canvas, "widget"),
        widgetURL("soroitime:///"),
      ]}
    >
      <HStack
        spacing={4}
        modifiers={[
          font({ size: 12, weight: "medium" }),
          foregroundStyle(muted),
        ]}
      >
        <Text>{props.running ? "Since" : "Today"}</Text>
        {props.running ? (
          <Text date={new Date(props.startedAt)} dateStyle="time" />
        ) : null}
      </HStack>
      {props.running ? (
        <Text
          date={new Date(props.startedAt)}
          dateStyle="timer"
          modifiers={[
            font({ size: 26, weight: "semibold", design: "monospaced" }),
            foregroundStyle(accent),
          ]}
        />
      ) : (
        <Text
          modifiers={[
            font({ size: 26, weight: "semibold", design: "monospaced" }),
            foregroundStyle(fg),
          ]}
        >
          {props.today}
        </Text>
      )}
      <Text
        modifiers={[
          font({ size: 14, weight: "medium" }),
          foregroundStyle(fg),
          lineLimit(1),
        ]}
      >
        {props.running ? props.title : "No timer running"}
      </Text>
      {props.detail ? (
        <Text
          modifiers={[font({ size: 12 }), foregroundStyle(muted), lineLimit(1)]}
        >
          {props.detail}
        </Text>
      ) : null}
    </VStack>
  );
};

export default createWidget("TimerWidget", TimerWidget, {
  running: false,
  id: "",
  title: "",
  detail: "",
  startedAt: 0,
  since: "",
  day: "",
  today: "0:00",
});
