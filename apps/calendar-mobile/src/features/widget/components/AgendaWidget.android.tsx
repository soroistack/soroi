import type { WidgetEnvironment } from "expo-widgets";
import type { AgendaWidgetProps } from "~/features/widget/agenda";
import { Box, Column, Row, Spacer, Text } from "@expo/ui/jetpack-compose";
import {
  background,
  cornerRadius,
  fillMaxSize,
  fillMaxWidth,
  height,
  paddingAll,
  size,
  width,
} from "@expo/ui/jetpack-compose/modifiers";
import { createWidget } from "expo-widgets";

// The 'widget' directive moves only this function's body into the widget runtime.
// So the colours and the row helper live inside it, not at module scope.
// Android widgets know only the colour scheme, not their size, so the list is cut at six rows.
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
  const rows = props.rows.slice(0, 6);

  const Item = ({
    row,
    index,
  }: {
    row: AgendaWidgetProps["rows"][number];
    index: number;
  }) => (
    <Column>
      {index === 0 || rows[index - 1]?.day !== row.day ? (
        <Text color={muted} style={{ fontSize: 11, fontWeight: "600" }}>
          {row.day}
        </Text>
      ) : null}
      <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
        <Box
          modifiers={[
            size(4, 28),
            cornerRadius(2),
            background(dark ? row.dark : row.light),
          ]}
        />
        <Spacer modifiers={[width(8)]} />
        <Column>
          <Text
            color={ink}
            maxLines={1}
            overflow="ellipsis"
            style={{ fontSize: 14, fontWeight: "500" }}
          >
            {row.title}
          </Text>
          <Text color={muted} maxLines={1} style={{ fontSize: 12 }}>
            {row.time}
          </Text>
        </Column>
      </Row>
    </Column>
  );

  return (
    <Column
      verticalArrangement={{ spacedBy: 6 }}
      modifiers={[
        fillMaxSize(),
        background(page),
        cornerRadius(16),
        paddingAll(14),
      ]}
    >
      {props.signedIn ? (
        <Row verticalAlignment="center">
          <Text color={ink} style={{ fontSize: 28, fontWeight: "600" }}>
            {props.date}
          </Text>
          <Spacer modifiers={[width(8)]} />
          <Column>
            <Text color={accent} style={{ fontSize: 13, fontWeight: "600" }}>
              {props.weekday}
            </Text>
            <Text color={muted} style={{ fontSize: 12 }}>
              {props.month}
            </Text>
          </Column>
        </Row>
      ) : (
        <Text color={ink} style={{ fontSize: 15, fontWeight: "600" }}>
          Calendar
        </Text>
      )}
      <Spacer modifiers={[height(2)]} />
      {rows.length > 0 ? (
        rows.map((row, index) => (
          <Item
            key={`${row.day}${row.title}${index}`}
            row={row}
            index={index}
          />
        ))
      ) : (
        <Text color={muted} style={{ fontSize: 13 }}>
          {props.note}
        </Text>
      )}
    </Column>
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
