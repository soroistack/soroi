import type { LiveActivityEnvironment } from "expo-widgets";
import type { TimerProps } from "~/features/live/timer-props";
import { HStack, Image, Text, VStack } from "@expo/ui/swift-ui";
import {
  font,
  foregroundStyle,
  lineLimit,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { createLiveActivity } from "expo-widgets";

// The running timer on the Lock Screen and in the Dynamic Island. Runs in the widget runtime.
const TimerActivity = (
  props: TimerProps,
  environment: LiveActivityEnvironment,
) => {
  "widget";
  const accent = environment.colorScheme === "dark" ? "#9ccfd8" : "#286983";
  const muted = environment.colorScheme === "dark" ? "#908caa" : "#797593";
  const started = new Date(props.startedAt);
  const timer = (size: number) => (
    <Text
      date={started}
      dateStyle="timer"
      modifiers={[
        font({ size, weight: "semibold", design: "monospaced" }),
        foregroundStyle(accent),
      ]}
    />
  );
  return {
    banner: (
      <VStack
        alignment="leading"
        spacing={4}
        modifiers={[padding({ all: 16 })]}
      >
        <HStack
          spacing={4}
          modifiers={[font({ size: 12 }), foregroundStyle(muted), lineLimit(1)]}
        >
          <Text>{props.detail ? `${props.detail} · since` : "Since"}</Text>
          <Text date={started} dateStyle="time" />
        </HStack>
        {timer(30)}
        <Text modifiers={[font({ size: 15, weight: "medium" }), lineLimit(1)]}>
          {props.title}
        </Text>
      </VStack>
    ),
    compactLeading: <Image systemName="timer" color={accent} />,
    compactTrailing: timer(14),
    minimal: <Image systemName="timer" color={accent} />,
    expandedLeading: <Image systemName="timer" color={accent} />,
    expandedTrailing: timer(18),
    expandedBottom: (
      <VStack
        alignment="leading"
        spacing={2}
        modifiers={[padding({ horizontal: 12 })]}
      >
        <Text modifiers={[font({ size: 15, weight: "medium" }), lineLimit(1)]}>
          {props.title}
        </Text>
        {props.detail ? (
          <Text modifiers={[font({ size: 12 }), foregroundStyle(muted)]}>
            {props.detail}
          </Text>
        ) : null}
      </VStack>
    ),
  };
};

export default createLiveActivity("TimerActivity", TimerActivity);
