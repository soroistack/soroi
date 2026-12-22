import type { NoteNode } from "~/features/events/notes-markdown";
import { Linking, Text } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";

/** The words of one line of notes. Each bold and italic mix is its own font file. */
export function NoteText({
  nodes,
  bold = false,
  italic = false,
}: {
  nodes: NoteNode[];
  bold?: boolean;
  italic?: boolean;
}) {
  const colors = useColors();
  const fontFamily = bold
    ? italic
      ? fonts.semiboldItalic
      : fonts.semibold
    : italic
      ? fonts.italic
      : fonts.body;
  return nodes.map((node, index) => {
    if (node.type === "text")
      return (
        <Text key={index} style={{ fontFamily }}>
          {node.text}
        </Text>
      );
    const children = (
      <NoteText
        nodes={node.children}
        bold={bold || node.type === "bold"}
        italic={italic || node.type === "italic"}
      />
    );
    if (node.type !== "link") return <Text key={index}>{children}</Text>;
    return (
      <Text
        key={index}
        accessibilityRole="link"
        onPress={() => void Linking.openURL(node.href)}
        style={{ color: colors.accent, textDecorationLine: "underline" }}
      >
        {children}
      </Text>
    );
  });
}
