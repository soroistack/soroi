import type { Tab } from "~/features/book/model";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

/** The sheet's tabs. A tap opens a tab, a long press opens its menu (rename, move, delete). */
export function TabBar({
  tabs,
  active,
  onPick,
  onAdd,
  onMenu,
}: {
  tabs: Tab[];
  active: string;
  onPick: (id: string) => void;
  onAdd: () => void;
  onMenu: (id: string) => void;
}) {
  const colors = useColors();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.tabs}
      style={{ backgroundColor: colors.canvas }}
    >
      {tabs.map((tab) => {
        const on = tab.id === active;
        return (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityHint="Long press for rename, move and delete"
            onPress={() => (on ? onMenu(tab.id) : onPick(tab.id))}
            onLongPress={() => onMenu(tab.id)}
            style={({ pressed }) => [
              styles.tab,
              {
                backgroundColor: on
                  ? colors.selected
                  : pressed
                    ? colors.pressed
                    : colors.surface,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.name,
                {
                  color: on ? colors.fg : colors.fgMuted,
                  fontFamily: on ? fonts.semibold : fonts.medium,
                },
              ]}
            >
              {tab.name}
            </Text>
          </Pressable>
        );
      })}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="New tab"
        onPress={onAdd}
        style={({ pressed }) => [
          styles.tab,
          { backgroundColor: pressed ? colors.pressed : colors.surface },
        ]}
      >
        <Icon name="add" color={colors.fgMuted} size={18} />
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tabs: { gap: 6, paddingHorizontal: 8, paddingVertical: 6 },
  tab: {
    height: 36,
    maxWidth: 180,
    paddingHorizontal: 14,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  name: { fontSize: 14 },
});
