import type { DayItem } from "~/features/views/items";
import { StyleSheet, Text, View } from "react-native";
import { ageOn } from "~/features/events/kind";
import { fonts, radius, useColors, useIsDark } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { PressScale } from "~/features/ui/components/PressScale";
import { dayLabel } from "~/features/views/format";
import { itemColors } from "~/features/views/item-colors";
import { titleOf } from "~/features/views/items";

function detailOf(item: DayItem) {
  if (item.type === "holiday") {
    const { name, localName } = item.holiday;
    return localName && localName !== name ? localName : "Public holiday";
  }
  if (item.type === "task") {
    const kind = item.task.done === null ? "Notes page" : "Task";
    if (item.lateSince)
      return `Due ${dayLabel(item.lateSince, "EEE d MMM")} · ${kind}`;
    if (item.task.undated) return `No date · ${kind}`;
    return item.time ? `${item.time} · ${kind}` : kind;
  }
  const { occurrence, calendar, time } = item;
  if (occurrence.kind === "birthday") {
    const age = ageOn(
      occurrence.seriesStart,
      occurrence.start,
      occurrence.birthYearKnown,
    );
    return age
      ? `Turns ${age} · ${calendar.name}`
      : `Birthday · ${calendar.name}`;
  }
  const place = occurrence.location ? ` · ${occurrence.location}` : "";
  return `${time ?? "Any time"}${place}`;
}

/** An event, Notes page or holiday on the day list, filled with its calendar's colour. */
export function DayItemRow({
  item,
  onPress,
  onToggleTask,
}: {
  item: DayItem;
  onPress?: () => void;
  onToggleTask?: () => void;
}) {
  const dark = useIsDark();
  const colors = useColors();
  const tone = itemColors(item, dark);
  const late = item.type === "task" && item.lateSince;
  const isTask = item.type === "task" && item.task.done !== null;
  const done = item.type === "task" && item.task.done === true;
  const lead =
    item.type === "holiday"
      ? "holiday"
      : item.type === "task"
        ? done
          ? "taskDone"
          : isTask
            ? "task"
            : "page"
        : item.occurrence.kind === "birthday"
          ? "birthday"
          : null;

  return (
    <PressScale
      accessibilityRole="button"
      disabled={!onPress && !onToggleTask}
      onPress={isTask ? onToggleTask : onPress}
      style={[styles.row, { backgroundColor: tone.fill }]}
    >
      {lead ? (
        <Icon name={lead} color={late ? colors.del : tone.dot} size={18} />
      ) : null}
      <View style={styles.text}>
        <Text
          numberOfLines={2}
          style={[styles.title, { color: tone.ink }, done && styles.done]}
        >
          {titleOf(item)}
        </Text>
        <Text numberOfLines={1} style={[styles.detail, { color: tone.ink }]}>
          {detailOf(item)}
        </Text>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.control,
  },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.medium, fontSize: 15 },
  done: { textDecorationLine: "line-through", opacity: 0.6 },
  detail: { fontFamily: fonts.body, fontSize: 13, opacity: 0.75 },
});
