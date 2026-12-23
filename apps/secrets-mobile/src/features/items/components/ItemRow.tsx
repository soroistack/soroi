import type { ViewItem } from "~/features/vault/view";
import { useState } from "react";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { KindIcon } from "~/features/items/components/KindIcon";
import { mainSecret, siteOf } from "~/features/items/item";
import { fonts, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

// The row and its copy button are siblings, so a tap on Copy never opens the item.
export function ItemRow({
  item,
  copied,
  onCopy,
}: {
  item: ViewItem;
  copied: boolean;
  onCopy: (text: string) => void;
}) {
  const colors = useColors();
  const [pressed, setPressed] = useState(false);
  const secret = mainSecret(item.data);
  const subtitle =
    item.data.username || (item.data.urls[0] ? siteOf(item.data.urls[0]) : "");
  return (
    <View style={[styles.row, pressed && { backgroundColor: colors.pressed }]}>
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          router.push({ pathname: "/item/[id]", params: { id: item.id } })
        }
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={styles.open}
      >
        <KindIcon kind={item.data.kind} />
        <View style={styles.text}>
          <Text numberOfLines={1} style={[styles.name, { color: colors.fg }]}>
            {item.data.name || "Untitled"}
          </Text>
          {subtitle || item.error ? (
            <Text
              numberOfLines={1}
              style={[
                styles.subtitle,
                { color: item.error ? colors.del : colors.fgSubtle },
              ]}
            >
              {item.error ? `Not saved: ${item.error}` : subtitle}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {secret?.value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Copy the ${secret.label.toLowerCase()}`}
          hitSlop={8}
          onPress={() => onCopy(secret.value)}
          style={({ pressed: down }) => [styles.copy, down && { opacity: 0.5 }]}
        >
          <Icon
            name={copied ? "check" : "copy"}
            color={copied ? colors.accent : colors.fgMuted}
            size={18}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", paddingRight: 12 },
  open: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: 16,
    paddingVertical: 10,
  },
  text: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.medium, fontSize: 16 },
  subtitle: { fontFamily: fonts.body, fontSize: 13 },
  copy: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
});
