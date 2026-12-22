import type { ReactNode } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { fileSizeLabel } from "~/features/files/file-kind";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

/** A file's name and size. */
export function FileChip({
  file,
  busy = false,
  children,
}: {
  file: { name: string; size: number };
  busy?: boolean;
  children?: ReactNode;
}) {
  const colors = useColors();
  return (
    <View style={[styles.chip, { backgroundColor: colors.raised }]}>
      <View style={[styles.mark, { backgroundColor: colors.surface }]}>
        {busy ? (
          <ActivityIndicator size="small" color={colors.fgSubtle} />
        ) : (
          <Icon name="file" color={colors.fgSubtle} size={18} />
        )}
      </View>
      <View style={styles.text}>
        <Text numberOfLines={1} style={[styles.name, { color: colors.fg }]}>
          {file.name}
        </Text>
        <Text style={[styles.size, { color: colors.fgMuted }]}>
          {fileSizeLabel(file.size)}
        </Text>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 8,
    paddingRight: 14,
    borderRadius: radius.control,
  },
  mark: {
    width: 36,
    height: 36,
    borderRadius: radius.chip,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flexShrink: 1 },
  name: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  size: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 16 },
});
