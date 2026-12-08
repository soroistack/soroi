import type { GroupData } from "~/features/api/types";
import { useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useConfirmPayment } from "~/features/api/queries";
import { shortDay } from "~/features/entries/days";
import { formatMoney } from "~/features/money/amount";
import { waitsForYou } from "~/features/payments/pay-details";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Card } from "~/features/ui/components/Card";

// Recent payments to the viewer that wait for "the money arrived".
export function ConfirmCard({ group }: { group: GroupData }) {
  const colors = useColors();
  const confirm = useConfirmPayment();
  const [now] = useState(() => Date.now());
  const youId = group.people.find((person) => person.isYou)?.id;
  const waiting = group.entries.filter((entry) =>
    waitsForYou(entry, youId, now),
  );
  if (!waiting.length) return null;
  const name = (id: string | undefined) =>
    group.people.find((person) => person.id === id)?.name ?? "Someone";

  return (
    <Card title="Did the money arrive?">
      {waiting.map((entry) => {
        const from = entry.shares.find((row) => row.paid > 0)?.personId;
        const busy =
          confirm.isPending && confirm.variables?.entryId === entry.id;
        return (
          <View key={entry.id} style={styles.row}>
            <Text numberOfLines={1} style={[styles.text, { color: colors.fg }]}>
              {name(from)} paid you{" "}
              <Text style={styles.amount}>
                {formatMoney(entry.amount, group.currency)}
              </Text>
              <Text style={{ color: colors.fgSubtle }}>
                {" "}
                · {shortDay(entry.day)}
              </Text>
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Confirm the payment from ${name(from)}`}
              disabled={busy}
              onPress={() =>
                confirm.mutate(
                  { entryId: entry.id },
                  {
                    onSuccess: () =>
                      void notificationAsync(NotificationFeedbackType.Success),
                    onError: (error) =>
                      Alert.alert("Not confirmed", error.message),
                  },
                )
              }
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: pressed ? colors.selected : colors.raised,
                  opacity: busy ? 0.5 : 1,
                },
              ]}
            >
              <Text style={[styles.buttonText, { color: colors.fg }]}>
                Confirm
              </Text>
            </Pressable>
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  text: { flex: 1, fontFamily: fonts.body, fontSize: 15 },
  amount: { fontFamily: fonts.monoMedium, fontSize: 14 },
  button: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: radius.chip,
    justifyContent: "center",
  },
  buttonText: { fontFamily: fonts.medium, fontSize: 13 },
});
