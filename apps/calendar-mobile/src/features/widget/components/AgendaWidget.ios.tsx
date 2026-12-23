import type { WidgetEnvironment } from "expo-widgets";
import type { AgendaWidgetProps } from "~/features/widget/agenda";
import {
  HStack,
  RoundedRectangle,
  Spacer,
  Text,
  VStack,
} from "@expo/ui/swift-ui";
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget } from "expo-widgets";

// The 'widget' directive moves only this function's body into the widget runtime.
// So the colours and the row helpers live inside it, not at module scope.
const AgendaWidget = (
  props: AgendaWidgetProps,
  environment: WidgetEnvironment,
) => {
  "widget";
  const dark = environment.colorScheme === "dark";
  const page = dark ? "#191724" : "#faf4ed";
  const ink = dark ? "#e0def4" : "#575279";
  const muted = dark ? "#908caa" : "#797593";
  const accent = dark ? "#c4a7e7" : "#765d99";
  const family = environment.widgetFamily ?? "systemMedium";

  if (family === "accessoryRectangular") {
    const next = props.rows[0];
    return (
      <VStack
        alignment="leading"
        spacing={1}
        modifiers={[
          containerBackground("#00000000", "widget"),
          frame({ maxWidth: Infinity, alignment: "leading" }),
        ]}
      >
        <Text modifiers={[font({ size: 13, weight: "semibold" })]}>
          {next ? next.title : props.note}
        </Text>
        {next ? (
          <Text modifiers={[font({ size: 12 })]}>
            {`${next.day} · ${next.time}`}
          </Text>
        ) : null}
      </VStack>
    );
  }

  const limit =
    family === "systemSmall" ? 2 : family === "systemMedium" ? 3 : 8;
  const rows = props.rows.slice(0, limit);
  const showDays = family !== "systemSmall";

  const Row = ({
    row,
    index,
  }: {
    row: AgendaWidgetProps["rows"][number];
    index: number;
  }) => (
    <VStack alignment="leading" spacing={3}>
      {showDays && (index === 0 || rows[index - 1]?.day !== row.day) ? (
        <Text
          modifiers={[
            font({ size: 11, weight: "semibold" }),
            foregroundStyle(muted),
          ]}
        >
          {row.day}
        </Text>
      ) : null}
      <HStack spacing={8}>
        <RoundedRectangle
          cornerRadius={2}
          modifiers={[
            foregroundStyle(dark ? row.dark : row.light),
            frame({ width: 4, height: 30 }),
          ]}
        />
        <VStack alignment="leading" spacing={1}>
          <Text
            modifiers={[
              font({ size: 14, weight: "medium" }),
              foregroundStyle(ink),
              lineLimit(1),
            ]}
          >
            {row.title}
          </Text>
          <Text
            modifiers={[
              font({ size: 12 }),
              foregroundStyle(muted),
              lineLimit(1),
            ]}
          >
            {row.time}
          </Text>
        </VStack>
        <Spacer />
      </HStack>
    </VStack>
  );

  const list =
    rows.length > 0 ? (
      <VStack alignment="leading" spacing={8}>
        {rows.map((row, index) => (
          <Row key={`${row.day}${row.title}${index}`} row={row} index={index} />
        ))}
      </VStack>
    ) : (
      <Text modifiers={[font({ size: 13 }), foregroundStyle(muted)]}>
        {props.note}
      </Text>
    );

  const date = (
    <VStack alignment="leading" spacing={0}>
      <Text
        modifiers={[
          font({ size: 13, weight: "semibold" }),
          foregroundStyle(accent),
        ]}
      >
        {props.weekday}
      </Text>
      <Text
        modifiers={[
          font({
            size: family === "systemSmall" ? 30 : 36,
            weight: "semibold",
          }),
          foregroundStyle(ink),
        ]}
      >
        {props.date}
      </Text>
      {family === "systemSmall" ? null : (
        <Text modifiers={[font({ size: 13 }), foregroundStyle(muted)]}>
          {props.month}
        </Text>
      )}
    </VStack>
  );

  const fill = [
    containerBackground(page, "widget"),
    frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" }),
  ];

  if (!props.signedIn) {
    return (
      <VStack alignment="leading" spacing={6} modifiers={fill}>
        <Text
          modifiers={[
            font({ size: 15, weight: "semibold" }),
            foregroundStyle(ink),
          ]}
        >
          Calendar
        </Text>
        <Text modifiers={[font({ size: 13 }), foregroundStyle(muted)]}>
          {props.note}
        </Text>
      </VStack>
    );
  }

  if (family === "systemMedium") {
    return (
      <HStack alignment="top" spacing={16} modifiers={fill}>
        <VStack
          alignment="leading"
          modifiers={[frame({ width: 84, alignment: "leading" })]}
        >
          {date}
        </VStack>
        {list}
        <Spacer />
      </HStack>
    );
  }

  return (
    <VStack
      alignment="leading"
      spacing={family === "systemSmall" ? 6 : 12}
      modifiers={fill}
    >
      {date}
      {list}
      <Spacer />
    </VStack>
  );
};

// Shown until the app has signed in and sent the first props.
export default createWidget("Agenda", AgendaWidget, {
  signedIn: false,
  weekday: "",
  date: "",
  month: "",
  rows: [],
  note: "Open Calendar and sign in.",
});
