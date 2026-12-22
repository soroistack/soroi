import type { PickedFile } from "~/features/chat/types";
import type { IconName } from "~/features/ui/components/Icon";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { pickFiles, pickPhotos, takePhoto } from "~/features/files/pick";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

const SOURCES: {
  icon: IconName;
  label: string;
  pick: () => Promise<PickedFile[]>;
}[] = [
  { icon: "photo", label: "Photos", pick: pickPhotos },
  { icon: "camera", label: "Camera", pick: takePhoto },
  { icon: "file", label: "Files", pick: pickFiles },
];

export function AttachMenu({
  onPick,
}: {
  onPick: (pick: () => Promise<PickedFile[]>) => void;
}) {
  const colors = useColors();
  return (
    <View style={styles.menu}>
      {SOURCES.map(({ icon, label, pick }) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          onPress={() => onPick(pick)}
          style={({ pressed }) => [
            styles.item,
            { backgroundColor: colors.raised, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Icon name={icon} color={colors.fgMuted} size={20} />
          <Text style={[styles.label, { color: colors.fg }]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  menu: { flexDirection: "row", gap: 6, padding: 4 },
  item: {
    flex: 1,
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: radius.control,
  },
  label: { fontFamily: fonts.medium, fontSize: 14 },
});
