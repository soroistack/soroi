import type { Draft } from "~/features/messages/format-input";
import type { IconName } from "~/features/ui/components/Icon";
import { StyleSheet, View } from "react-native";
import { ToolButton } from "~/features/composer/components/ToolButton";
import {
  addCodeBlock,
  addLink,
  toggleLines,
  toggleMark,
} from "~/features/messages/format-input";

const TOOLS: {
  icon: IconName;
  label: string;
  apply: (draft: Draft) => Draft;
}[] = [
  { icon: "bold", label: "Bold", apply: (d) => toggleMark(d, "bold") },
  { icon: "italic", label: "Italic", apply: (d) => toggleMark(d, "italic") },
  {
    icon: "strike",
    label: "Strikethrough",
    apply: (d) => toggleMark(d, "strike"),
  },
  { icon: "link", label: "Link", apply: addLink },
  { icon: "bullet", label: "List", apply: (d) => toggleLines(d, "bullet") },
  {
    icon: "number",
    label: "Numbered list",
    apply: (d) => toggleLines(d, "number"),
  },
  { icon: "quote", label: "Quote", apply: (d) => toggleLines(d, "quote") },
  { icon: "code", label: "Code", apply: (d) => toggleMark(d, "code") },
  { icon: "codeBlock", label: "Code block", apply: addCodeBlock },
];

export function FormatBar({
  draft,
  onChange,
}: {
  draft: Draft;
  onChange: (next: Draft) => void;
}) {
  return (
    <View style={styles.bar}>
      {TOOLS.map(({ icon, label, apply }) => (
        <ToolButton
          key={label}
          icon={icon}
          label={label}
          onPress={() => onChange(apply(draft))}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", justifyContent: "space-between" },
});
