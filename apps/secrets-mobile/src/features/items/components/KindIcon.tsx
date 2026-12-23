import type { ItemKind } from "@soroi/secrets-crypto";
import type { IconName } from "~/features/ui/components/Icon";
import { StyleSheet, View } from "react-native";
import { radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";

const ICON: Record<ItemKind, IconName> = {
  login: "login",
  api_key: "key",
  env: "env",
  note: "note",
};

export function KindIcon({ kind }: { kind: ItemKind }) {
  const colors = useColors();
  return (
    <View style={[styles.box, { backgroundColor: colors.raised }]}>
      <Icon name={ICON[kind] ?? "key"} color={colors.fgMuted} size={18} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: 34,
    height: 34,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
});
