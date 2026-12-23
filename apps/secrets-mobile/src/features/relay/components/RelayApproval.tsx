import { useState } from "react";
import { Alert, Modal, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRelayAgent } from "~/features/relay/use-relay-agent";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Icon } from "~/features/ui/components/Icon";

export function RelayApproval({ unlocked }: { unlocked: boolean }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { current, allow, decline } = useRelayAgent(unlocked);
  const [busy, setBusy] = useState(false);

  async function onAllow() {
    if (!current) return;
    setBusy(true);
    try {
      await allow(current);
    } catch (error) {
      Alert.alert(
        "It did not work",
        error instanceof Error ? error.message : "Try again from the agent.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      visible={current !== null}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (current) decline(current);
      }}
    >
      <View style={[styles.scrim, { backgroundColor: colors.scrim }]}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              paddingBottom: insets.bottom + 16,
            },
          ]}
        >
          <View style={styles.head}>
            <Icon name="agent" color={colors.accent} size={20} />
            <Text style={[styles.title, { color: colors.fg }]}>
              An AI agent asks
            </Text>
          </View>
          <Text style={[styles.summary, { color: colors.fg }]}>
            {current?.plan.summary}
          </Text>
          <Text style={[styles.hint, { color: colors.fgSubtle }]}>
            You can restore it later from the item's history or the trash.
          </Text>
          <View style={styles.actions}>
            <Button
              label="Decline"
              grow
              disabled={busy}
              onPress={() => {
                if (current) decline(current);
              }}
            />
            <Button
              label="Allow"
              kind="primary"
              grow
              busy={busy}
              onPress={() => void onAllow()}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 12,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontFamily: fonts.semibold, fontSize: 17 },
  summary: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  hint: { fontFamily: fonts.body, fontSize: 13 },
  actions: { flexDirection: "row", gap: 8, paddingTop: 8 },
});
