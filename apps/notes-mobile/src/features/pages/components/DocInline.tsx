import type { TextStyle } from "react-native";
import type { DocNode } from "~/features/doc/doc";
import { router } from "expo-router";
import { Linking, Text } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";

type Props = { nodes: DocNode[] | undefined; titles: Map<string, string> };

export function DocInline({ nodes, titles }: Props) {
  const colors = useColors();
  return (
    <>
      {(nodes ?? []).map((node, i) => {
        if (node.type === "hardBreak") return <Text key={i}>{"\n"}</Text>;
        if (node.type === "pageLink") {
          const id = String(node.attrs?.id ?? "");
          return (
            <Text
              key={i}
              onPress={() =>
                router.push({ pathname: "/page/[id]", params: { id } })
              }
              style={{
                color: colors.accent,
                fontFamily: fonts.medium,
                backgroundColor: colors.accentSoft,
              }}
            >
              {titles.get(id) || "Untitled"}
            </Text>
          );
        }
        const types = new Set((node.marks ?? []).map((m) => m.type));
        const href = node.marks?.find((m) => m.type === "link")?.attrs?.href;
        const style: { -readonly [K in keyof TextStyle]: TextStyle[K] } = {};
        if (types.has("bold")) style.fontFamily = fonts.semibold;
        if (types.has("italic")) style.fontFamily = fonts.bodyItalic;
        if (types.has("code")) {
          style.fontFamily = fonts.mono;
          style.backgroundColor = colors.raised;
          style.fontSize = 15;
        }
        const lines = [
          types.has("underline") && "underline",
          types.has("strike") && "line-through",
        ].filter(Boolean);
        if (lines.length)
          style.textDecorationLine = lines.join(
            " ",
          ) as TextStyle["textDecorationLine"];
        if (typeof href === "string") {
          style.color = colors.accent;
          style.textDecorationLine = "underline";
        }
        return (
          <Text
            key={i}
            style={style}
            onPress={
              typeof href === "string"
                ? () => void Linking.openURL(href)
                : undefined
            }
          >
            {node.text}
          </Text>
        );
      })}
    </>
  );
}
