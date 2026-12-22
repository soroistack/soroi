import { Pressable, StyleSheet, Text, View } from "react-native";
import { NoteText } from "~/features/events/components/NoteText";
import { parseNotes } from "~/features/events/notes-markdown";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

const headingSizes = [19, 17];

/** Event notes with their formatting, as on the web. Without onCheck the checkboxes are read-only. */
export function NotesView({
  notes,
  onCheck,
}: {
  notes: string;
  onCheck?: (line: number, done: boolean) => void;
}) {
  const colors = useColors();
  const ink = { color: colors.fg };
  return (
    <View style={[styles.notes, { backgroundColor: colors.surface }]}>
      {parseNotes(notes).map((line, index) => {
        if (line.type === "heading") {
          const fontSize = headingSizes[line.level - 1] ?? 15;
          return (
            <Text
              key={index}
              accessibilityRole="header"
              style={[
                styles.heading,
                ink,
                { fontSize, lineHeight: fontSize + 7 },
                index === 0 && { marginTop: 0 },
              ]}
            >
              <NoteText nodes={line.content} bold />
            </Text>
          );
        }
        const text = <NoteText nodes={line.content} />;
        if (line.type === "text")
          return (
            <Text key={index} style={[styles.text, ink]}>
              {text}
            </Text>
          );
        const indent = { marginLeft: line.indent * 20 };
        if (line.type === "item")
          return (
            <View key={index} style={[styles.item, indent]}>
              <Text
                style={[styles.text, styles.marker, { color: colors.fgMuted }]}
              >
                {line.marker}
              </Text>
              <Text style={[styles.text, styles.grow, ink]}>{text}</Text>
            </View>
          );
        return (
          <Pressable
            key={index}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: line.done, disabled: !onCheck }}
            disabled={!onCheck}
            onPress={() => onCheck?.(index, !line.done)}
            style={({ pressed }) => [
              styles.check,
              indent,
              onCheck && styles.touch,
              pressed && { opacity: 0.5 },
            ]}
          >
            <Icon
              name={line.done ? "checkDone" : "check"}
              color={line.done && onCheck ? colors.accent : colors.fgMuted}
              size={22}
            />
            <Text
              style={[
                styles.text,
                styles.grow,
                { color: line.done ? colors.fgMuted : colors.fg },
              ]}
            >
              {text}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  notes: { borderRadius: radius.panel, padding: 14 },
  text: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, minHeight: 22 },
  heading: { marginTop: 12, marginBottom: 4 },
  item: { flexDirection: "row", gap: 8 },
  marker: { minWidth: 16 },
  grow: { flex: 1 },
  check: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 4,
  },
  touch: { minHeight: 44 },
});
