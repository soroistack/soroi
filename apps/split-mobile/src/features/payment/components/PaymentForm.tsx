import type { EntryData, GroupData, TransferData } from "~/features/api/types";
import { useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { router, Stack } from "expo-router";
import { Alert, StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useConfirmPayment } from "~/features/api/queries";
import { localToday } from "~/features/entries/days";
import { DayField } from "~/features/expense/components/DayField";
import { TextHeaderButton } from "~/features/expense/components/TextHeaderButton";
import { AMOUNT_KEYBOARD } from "~/features/expense/keyboard";
import { useDeleteEntry } from "~/features/expense/use-delete-entry";
import { useSaveEntry } from "~/features/expense/use-save-entry";
import { amountText, parseAmount } from "~/features/money/amount";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Choice } from "~/features/ui/components/Choice";
import { Field } from "~/features/ui/components/Field";

// A payment from one person to another, as the web PaymentDialog.
export function PaymentForm({
  group,
  entry,
  preset,
}: {
  group: GroupData;
  entry?: EntryData;
  preset?: TransferData;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const cur = group.currency;
  const people = group.people;
  const youId = people.find((person) => person.isYou)?.id;
  const before = {
    from: entry?.shares.find((row) => row.paid > 0)?.personId,
    to: entry?.shares.find((row) => row.owed > 0)?.personId,
  };
  const [from, setFrom] = useState(
    before.from ?? preset?.from ?? youId ?? people[0]?.id ?? "",
  );
  const [to, setTo] = useState(
    before.to ??
      preset?.to ??
      people.find((person) => person.id !== from)?.id ??
      "",
  );
  const start = entry?.amount ?? preset?.amount;
  const [amount, setAmount] = useState(
    start === undefined ? "" : amountText(start, cur),
  );
  const [day, setDay] = useState(entry?.day ?? localToday());
  const total = parseAmount(amount, cur);
  const nameOf = (id: string) =>
    people.find((person) => person.id === id)?.name;
  const label = (person: { name: string; isYou: boolean }) =>
    person.isYou ? `${person.name} (you)` : person.name;
  const save = useSaveEntry(entry);
  const remove = useDeleteEntry(group.id);
  const confirm = useConfirmPayment();
  const receiverIsYou = before.to !== undefined && before.to === youId;
  const problem =
    from === to
      ? "Pick two different people."
      : !total
        ? "Give the amount."
        : null;

  function submit() {
    if (problem || !total) {
      Alert.alert("Not saved yet", problem ?? "Give the amount.");
      return;
    }
    save.submit(
      {
        groupId: group.id,
        entryId: entry?.id,
        kind: "payment",
        title: `${nameOf(from)} paid ${nameOf(to)}`,
        amount: total,
        day,
        payers: [{ personId: from, paid: total }],
        split: { mode: "exact", parts: [{ personId: to, value: total }] },
      },
      () => {
        void notificationAsync(NotificationFeedbackType.Success);
        router.back();
      },
    );
  }

  const pick = (
    title: string,
    value: string,
    onChange: (id: string) => void,
  ) => (
    <View style={styles.section}>
      <Text style={[styles.label, { color: colors.fgMuted }]}>{title}</Text>
      <View style={styles.choices}>
        {people.map((person) => (
          <Choice
            key={person.id}
            label={label(person)}
            selected={value === person.id}
            onPress={() => onChange(person.id)}
          />
        ))}
      </View>
    </View>
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: entry ? "Edit payment" : "Record payment",
          headerLeft: () => (
            <TextHeaderButton label="Cancel" onPress={() => router.back()} />
          ),
          headerRight: () => (
            <TextHeaderButton
              label="Save"
              strong
              busy={save.isPending}
              onPress={submit}
            />
          ),
        }}
      />
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 32 },
        ]}
      >
        {pick("From", from, setFrom)}
        {pick("To", to, setTo)}
        <Field
          label={`Amount ${cur}`}
          placeholder="0.00"
          value={amount}
          onChangeText={setAmount}
          keyboardType={AMOUNT_KEYBOARD}
          style={styles.amount}
        />
        <DayField value={day} onChange={setDay} />
        {problem ? (
          <Text style={[styles.problem, { color: colors.del }]}>{problem}</Text>
        ) : null}
        {entry?.confirmedAt ? (
          <Text style={[styles.status, { color: colors.add }]}>
            {receiverIsYou ? "You" : nameOf(before.to ?? "")} confirmed getting
            this payment.
          </Text>
        ) : entry && !receiverIsYou ? (
          <Text style={[styles.status, { color: colors.fgSubtle }]}>
            {nameOf(before.to ?? "") ?? "The receiver"} has not confirmed
            getting this payment.
          </Text>
        ) : null}
        <View style={styles.actions}>
          {entry && receiverIsYou && !entry.confirmedAt ? (
            <Button
              label="Confirm I got it"
              kind="primary"
              busy={confirm.isPending}
              onPress={() =>
                confirm.mutate(
                  { entryId: entry.id },
                  {
                    onSuccess: () => {
                      void notificationAsync(NotificationFeedbackType.Success);
                      router.back();
                    },
                    onError: (error) =>
                      Alert.alert("Not confirmed", error.message),
                  },
                )
              }
            />
          ) : null}
          <Button
            label={entry ? "Save" : "Record payment"}
            kind="primary"
            busy={save.isPending}
            onPress={submit}
          />
          {entry ? (
            <Button
              label="Delete"
              kind="danger"
              busy={remove.isPending}
              onPress={() =>
                remove.confirm(
                  entry,
                  `the payment from ${nameOf(from) ?? "someone"}`,
                )
              }
            />
          ) : null}
        </View>
      </KeyboardAwareScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 18 },
  section: { gap: 10 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  amount: { fontFamily: fonts.monoMedium, fontSize: 20 },
  problem: { fontFamily: fonts.body, fontSize: 14 },
  status: { fontFamily: fonts.body, fontSize: 14 },
  actions: { gap: 10 },
});
