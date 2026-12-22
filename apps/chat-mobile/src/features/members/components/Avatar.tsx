import { StyleSheet, Text, View } from "react-native";
import { memberTint } from "~/features/members/member-tint";
import { fonts, useColors, useIsDark } from "~/features/theme/theme";

function initials(name: string | null, email: string | null) {
  const source = name?.trim() || email?.split("@")[0] || "?";
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function Avatar({
  person,
  size = 36,
}: {
  person: { name: string; email?: string; color?: string | null } | null;
  size?: number;
}) {
  const colors = useColors();
  const dark = useIsDark();
  const [background, color] = memberTint(person?.color ?? null, dark) ?? [
    colors.raised,
    colors.fgMuted,
  ];
  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: background,
        },
      ]}
    >
      <Text style={[styles.text, { color, fontSize: Math.round(size * 0.36) }]}>
        {initials(person?.name ?? null, person?.email ?? null)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: "center", justifyContent: "center" },
  text: { fontFamily: fonts.medium },
});
