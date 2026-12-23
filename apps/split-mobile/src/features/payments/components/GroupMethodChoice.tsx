import { router } from "expo-router";
import { Alert, StyleSheet, Text, View } from "react-native";
import { usePaymentsMine, useSetGroupMethod } from "~/features/api/queries";
import { KIND_LABEL, methodShort } from "~/features/payments/pay-details";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Choice } from "~/features/ui/components/Choice";

// Which of the viewer's payment methods this group sees.
export function GroupMethodChoice({ groupId }: { groupId: string }) {
  const colors = useColors();
  const mine = usePaymentsMine();
  const pick = useSetGroupMethod();
  const methods = mine.data?.methods ?? [];
  const chosen =
    mine.data?.groupChoices.find((item) => item.groupId === groupId)
      ?.methodId ?? null;
  const set = (methodId: string | null) =>
    pick.mutate(
      { groupId, methodId },
      { onError: (error) => Alert.alert("Not changed", error.message) },
    );

  return (
    <View style={styles.section}>
      <Text style={[styles.label, { color: colors.fgMuted }]}>
        Your payment details here
      </Text>
      {methods.length ? (
        <View style={styles.choices}>
          <Choice
            label="All, the default first"
            selected={chosen === null}
            onPress={() => set(null)}
          />
          {methods.map((method) => (
            <Choice
              key={method.id}
              label={`${KIND_LABEL[method.kind]} ${methodShort(method.kind, method.value)}`}
              selected={chosen === method.id}
              onPress={() => set(method.id)}
            />
          ))}
        </View>
      ) : mine.data ? (
        <>
          <Text style={[styles.hint, { color: colors.fgSubtle }]}>
            You have no payment details yet. Add them so people here can pay you
            back.
          </Text>
          <Button
            label="Add payment details"
            onPress={() => router.push("/payment-details")}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  hint: { fontFamily: fonts.body, fontSize: 13 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
