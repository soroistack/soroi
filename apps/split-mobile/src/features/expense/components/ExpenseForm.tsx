import type { EntryData, GroupData } from "~/features/api/types";
import { useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { router, Stack } from "expo-router";
import { Alert, StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DayField } from "~/features/expense/components/DayField";
import { PasteSection } from "~/features/expense/components/PasteSection";
import { PayersSection } from "~/features/expense/components/PayersSection";
import { PhotoSection } from "~/features/expense/components/PhotoSection";
import { SplitSection } from "~/features/expense/components/SplitSection";
import { TextHeaderButton } from "~/features/expense/components/TextHeaderButton";
import { AMOUNT_KEYBOARD } from "~/features/expense/keyboard";
import { useDeleteEntry } from "~/features/expense/use-delete-entry";
import { useExpenseForm } from "~/features/expense/use-expense-form";
import { useSaveEntry } from "~/features/expense/use-save-entry";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Field } from "~/features/ui/components/Field";
import { TextButton } from "~/features/ui/components/TextButton";

export function ExpenseForm({
  group,
  entry,
}: {
  group: GroupData;
  entry?: EntryData;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const form = useExpenseForm(group, entry);
  const save = useSaveEntry(entry);
  const remove = useDeleteEntry(group.id);
  const [pasting, setPasting] = useState(false);

  function submit() {
    if (form.problem || !form.total) {
      Alert.alert("Not saved yet", form.problem ?? "Give the amount.");
      return;
    }
    save.submit(
      {
        groupId: group.id,
        entryId: entry?.id,
        kind: "expense",
        title: form.title,
        amount: form.total,
        day: form.day,
        note: form.note,
        payers: form.payers,
        split: { mode: form.mode, parts: form.parts },
        receipt: form.photo,
      },
      () => {
        void notificationAsync(NotificationFeedbackType.Success);
        router.back();
      },
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: entry ? "Edit expense" : "Add expense",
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
        <Field
          label="What for"
          placeholder="Dinner, tickets, groceries"
          value={form.title}
          onChangeText={form.setTitle}
          autoFocus={!entry}
          returnKeyType="next"
        />
        <Field
          label={`Amount ${group.currency}`}
          placeholder="0.00"
          value={form.amount}
          onChangeText={form.setAmount}
          keyboardType={AMOUNT_KEYBOARD}
          hint="Type 12.40+8.60 to add up a receipt."
          style={styles.amount}
        />
        {entry ? null : pasting ? (
          <PasteSection form={form} />
        ) : (
          <TextButton
            label="Paste an order or receipt"
            onPress={() => setPasting(true)}
          />
        )}
        <PayersSection form={form} />
        <SplitSection form={form} />
        <DayField value={form.day} onChange={form.setDay} />
        <Field
          label="Note"
          placeholder="Optional"
          value={form.note}
          onChangeText={form.setNote}
          multiline
          style={styles.note}
        />
        <PhotoSection form={form} receiptId={entry?.receiptId ?? null} />
        {form.problem ? (
          <Text style={[styles.problem, { color: colors.del }]}>
            {form.problem}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <Button
            label={entry ? "Save" : "Add expense"}
            kind="primary"
            busy={save.isPending}
            onPress={submit}
          />
          {entry ? (
            <Button
              label="Delete"
              kind="danger"
              busy={remove.isPending}
              onPress={() => remove.confirm(entry, `"${entry.title}"`)}
            />
          ) : null}
        </View>
      </KeyboardAwareScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 18 },
  amount: { fontFamily: fonts.monoMedium, fontSize: 20 },
  note: { minHeight: 80, paddingTop: 12, textAlignVertical: "top" },
  problem: { fontFamily: fonts.body, fontSize: 14 },
  actions: { gap: 10 },
});
