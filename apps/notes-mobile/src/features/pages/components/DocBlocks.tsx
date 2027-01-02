import type { DocNode } from "~/features/doc/doc";
import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";
import { DocInline } from "~/features/pages/components/DocInline";
import { imageUri } from "~/features/store/images";
import { currentAccount } from "~/features/sync/sync-state";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

type Props = { blocks: DocNode[] | undefined; titles: Map<string, string> };

const HEADINGS = { 1: 26, 2: 21, 3: 18 } as Record<number, number>;

/** A read-only rendering of doc blocks, for pages the phone editor would change. */
export function DocBlocks({ blocks, titles }: Props) {
  const colors = useColors();
  const account = currentAccount();
  const text = {
    color: colors.fg,
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 26,
  };
  return (
    <>
      {(blocks ?? []).map((block, i) => {
        switch (block.type) {
          case "heading": {
            const size = HEADINGS[Number(block.attrs?.level ?? 1)] ?? 18;
            return (
              <Text
                key={i}
                style={[
                  text,
                  {
                    fontFamily: fonts.semibold,
                    fontSize: size,
                    lineHeight: size * 1.3,
                  },
                ]}
              >
                <DocInline nodes={block.content} titles={titles} />
              </Text>
            );
          }
          case "bulletList":
          case "orderedList":
            return (
              <View key={i} style={styles.list}>
                {(block.content ?? []).map((item, n) => (
                  <View key={n} style={styles.item}>
                    <Text
                      style={[text, styles.marker, { color: colors.accent }]}
                    >
                      {block.type === "bulletList"
                        ? "•"
                        : `${Number(block.attrs?.start ?? 1) + n}.`}
                    </Text>
                    <View style={styles.itemBody}>
                      <DocBlocks blocks={item.content} titles={titles} />
                    </View>
                  </View>
                ))}
              </View>
            );
          case "taskList":
            return (
              <View key={i} style={styles.list}>
                {(block.content ?? []).map((item, n) => {
                  const checked = item.attrs?.checked === true;
                  return (
                    <View
                      key={n}
                      style={styles.item}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked, disabled: true }}
                    >
                      <View style={styles.box}>
                        <Icon
                          name={checked ? "boxTicked" : "box"}
                          color={checked ? colors.accent : colors.fgSubtle}
                          size={20}
                        />
                      </View>
                      <View style={styles.itemBody}>
                        <DocBlocks blocks={item.content} titles={titles} />
                      </View>
                    </View>
                  );
                })}
              </View>
            );
          case "blockquote":
            return (
              <View
                key={i}
                style={[styles.quote, { borderLeftColor: colors.accent }]}
              >
                <DocBlocks blocks={block.content} titles={titles} />
              </View>
            );
          case "codeBlock":
            return (
              <Text
                key={i}
                style={[
                  styles.code,
                  { backgroundColor: colors.raised, color: colors.fg },
                ]}
              >
                {(block.content ?? []).map((t) => t.text).join("")}
              </Text>
            );
          case "image": {
            const src = String(block.attrs?.src ?? "");
            const uri = imageUri(src, account?.base ?? null);
            const headers =
              uri.startsWith("http") && account
                ? { Authorization: `Bearer ${account.token}` }
                : undefined;
            return (
              <Image
                key={i}
                source={{ uri, headers }}
                contentFit="contain"
                transition={200}
                accessibilityLabel={String(block.attrs?.alt ?? "Image")}
                style={[styles.image, { backgroundColor: colors.raised }]}
              />
            );
          }
          case "horizontalRule":
            return (
              <View
                key={i}
                style={[styles.rule, { backgroundColor: colors.lineStrong }]}
              />
            );
          default:
            return (
              <Text key={i} style={text}>
                <DocInline nodes={block.content} titles={titles} />
              </Text>
            );
        }
      })}
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: 4 },
  item: { flexDirection: "row", gap: 8 },
  marker: { minWidth: 18 },
  box: { height: 26, justifyContent: "center" },
  itemBody: { flex: 1, gap: 4 },
  quote: { borderLeftWidth: 3, paddingLeft: 12, gap: 6 },
  code: {
    fontFamily: fonts.mono,
    fontSize: 14,
    lineHeight: 21,
    padding: 12,
    borderRadius: radius.control,
  },
  image: { width: "100%", aspectRatio: 4 / 3, borderRadius: radius.control },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: 8 },
});
