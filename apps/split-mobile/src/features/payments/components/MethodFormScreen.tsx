import type { MethodKind } from "~/features/payments/pay-details";
import { useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Alert, StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  usePaymentsMine,
  useRemoveMethod,
  useSaveMethod,
  useSetDefaultMethod,
} from "~/features/api/queries";
import { TextHeaderButton } from "~/features/expense/components/TextHeaderButton";
import {
  checkMethod,
  formatIban,
  handleExample,
  KIND_LABEL,
  METHOD_KINDS,
} from "~/features/payments/pay-details";
import { fonts, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Field } from "~/features/ui/components/Field";
import { ScreenState } from "~/features/ui/components/ScreenState";
import { Segmented } from "~/features/ui/components/Segmented";

// "Bank transfer" wraps in a quarter of a phone screen.
const KINDS = METHOD_KINDS.map(
  (kind) => [kind, kind === "iban" ? "Bank" : KIND_LABEL[kind]] as const,
);

/** Adds a way to get paid, or edits one (`id`), as the web MethodDialog. */
export function MethodFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const mine = usePaymentsMine();
  if (!mine.data)
    return (
      <ScreenState error={mine.error} onRetry={() => void mine.refetch()} />
    );
  const method = id ? mine.data.methods.find((item) => item.id === id) : null;
  if (id && !method)
    return (
      <ScreenState
        error={new Error("This method was removed.")}
        onRetry={() => void mine.refetch()}
      />
    );
  return (
    <MethodForm method={method ?? undefined} count={mine.data.methods.length} />
  );
}

function MethodForm({
  method,
  count,
}: {
  method?: {
    id: string;
    kind: MethodKind;
    value: string;
    holder: string;
    isDefault: boolean;
  };
  count: number;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const save = useSaveMethod();
  const remove = useRemoveMethod();
  const setDefault = useSetDefaultMethod();
  const [kind, setKind] = useState<MethodKind>(method?.kind ?? "iban");
  const [value, setValue] = useState(
    method
      ? method.kind === "iban"
        ? formatIban(method.value)
        : method.value
      : "",
  );
  const [holder, setHolder] = useState(method?.holder ?? "");
  const [tried, setTried] = useState(false);
  const checked = checkMethod(kind, value, holder);
  const problem = tried && !checked.ok ? checked.error : null;
  const onError = (error: Error) => Alert.alert("Not saved", error.message);

  function submit() {
    setTried(true);
    if (!checked.ok) return;
    save.mutate(
      {
        id: method?.id,
        kind,
        value,
        holder: kind === "iban" ? holder : undefined,
      },
      {
        onSuccess: () => {
          void notificationAsync(NotificationFeedbackType.Success);
          router.back();
        },
        onError,
      },
    );
  }

  function confirmRemove() {
    if (!method) return;
    Alert.alert(
      `Remove ${KIND_LABEL[method.kind]}?`,
      "People in your groups no longer see it.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () =>
            remove.mutate(
              { id: method.id },
              { onSuccess: () => router.back(), onError },
            ),
        },
      ],
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: method ? "Edit method" : "Add method",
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
        <Segmented
          options={KINDS}
          value={kind}
          onChange={(next) => {
            setKind(next);
            setTried(false);
          }}
        />
        {kind === "iban" ? (
          <>
            <Field
              label="IBAN"
              placeholder="EE38 2200 2210 2014 5685"
              value={value}
              onChangeText={setValue}
              onEndEditing={() => value && setTried(true)}
              autoCapitalize="characters"
              autoCorrect={false}
              style={{ fontFamily: fonts.mono }}
            />
            <Field
              label="Account holder"
              value={holder}
              onChangeText={setHolder}
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={70}
            />
          </>
        ) : (
          <Field
            label={`Your ${KIND_LABEL[kind]} link`}
            placeholder={handleExample(kind)}
            value={value}
            onChangeText={setValue}
            onEndEditing={() => value && setTried(true)}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
        )}
        {problem ? (
          <Text style={[styles.problem, { color: colors.del }]}>{problem}</Text>
        ) : null}
        <Text style={[styles.note, { color: colors.fgSubtle }]}>
          Only people who share a group with you see this. Split e-mails you
          after every change.
        </Text>
        <View style={styles.actions}>
          <Button
            label={method ? "Save" : "Add"}
            kind="primary"
            busy={save.isPending}
            onPress={submit}
          />
          {method && !method.isDefault && count > 1 ? (
            <Button
              label="Show this first in my groups"
              busy={setDefault.isPending}
              onPress={() =>
                setDefault.mutate(
                  { id: method.id },
                  { onSuccess: () => router.back(), onError },
                )
              }
            />
          ) : null}
          {method ? (
            <Button
              label="Remove"
              kind="danger"
              busy={remove.isPending}
              onPress={confirmRemove}
            />
          ) : null}
        </View>
      </KeyboardAwareScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 18 },
  problem: { fontFamily: fonts.body, fontSize: 14 },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  actions: { gap: 10 },
});
