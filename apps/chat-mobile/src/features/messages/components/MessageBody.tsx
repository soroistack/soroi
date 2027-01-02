import type { MessageBlock } from "~/features/messages/message-text";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useChat } from "~/features/chat/store";
import { countOnlyEmojis } from "~/features/emojis/emoji-only";
import { InlineText } from "~/features/messages/components/InlineText";
import { parseMessage } from "~/features/messages/message-text";
import { fonts, radius, useColors } from "~/features/theme/theme";

const MAX_BIG = 12;

// A message of a few emojis and nothing else shows them big.
function isFewEmojis(
  blocks: MessageBlock[],
  exists: (name: string) => boolean,
) {
  let count = 0;
  for (const block of blocks) {
    if (block.kind !== "line") return false;
    for (const part of block.children) {
      if (part.kind === "emoji" && exists(part.name)) count++;
      else if (part.kind === "text") {
        const found = countOnlyEmojis(part.text);
        if (found === null) return false;
        count += found;
      } else return false;
    }
  }
  return count > 0 && count <= MAX_BIG;
}

export function MessageBody({ body }: { body: string }) {
  const colors = useColors();
  const emojis = useChat((state) => state.emojis);
  const blocks = parseMessage(body);
  const big = isFewEmojis(blocks, (name) =>
    emojis.some((item) => item.name === name),
  );
  const text = [styles.text, { color: colors.fg }];
  return (
    <View>
      {blocks.map((block, index) => {
        if (block.kind === "line")
          return (
            <Text key={index} style={big ? styles.big : text}>
              <InlineText
                parts={block.children}
                emojiSize={big ? 34 : undefined}
              />
            </Text>
          );
        if (block.kind === "block")
          return (
            <ScrollView
              key={index}
              horizontal
              style={[styles.block, { backgroundColor: colors.raised }]}
              contentContainerStyle={styles.blockContent}
            >
              <Text style={[styles.code, { color: colors.fg }]}>
                {block.text}
              </Text>
            </ScrollView>
          );
        if (block.kind === "quote")
          return (
            <View
              key={index}
              style={[styles.quote, { backgroundColor: colors.accentSoft }]}
            >
              {block.lines.map((line, at) => (
                <Text key={at} style={[styles.text, { color: colors.fgMuted }]}>
                  <InlineText parts={line} />
                </Text>
              ))}
            </View>
          );
        return block.items.map((item, at) => (
          <View key={`${index}-${at}`} style={styles.item}>
            <Text style={[styles.marker, { color: colors.fgSubtle }]}>
              {block.start === null ? "•" : `${block.start + at}.`}
            </Text>
            <Text style={[text, styles.itemText]}>
              <InlineText parts={item} />
            </Text>
          </View>
        ));
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  big: { fontSize: 32, lineHeight: 42 },
  block: {
    flexGrow: 0,
    marginVertical: 4,
    borderRadius: radius.control,
  },
  blockContent: { paddingHorizontal: 12, paddingVertical: 8 },
  code: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 20 },
  quote: {
    marginVertical: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.control,
  },
  item: { flexDirection: "row", gap: 8 },
  marker: {
    minWidth: 20,
    textAlign: "right",
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
  },
  itemText: { flex: 1 },
});
