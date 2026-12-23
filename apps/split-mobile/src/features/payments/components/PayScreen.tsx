import type { GroupData, TransferData } from "~/features/api/types";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { router, Stack, useLocalSearchParams } from "expo-router";
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  useGroup,
  usePayDetails,
  useRequestDetails,
} from "~/features/api/queries";
import { localToday } from "~/features/entries/days";
import { TextHeaderButton } from "~/features/expense/components/TextHeaderButton";
import { useSaveEntry } from "~/features/expense/use-save-entry";
import { amountText, formatMoney } from "~/features/money/amount";
import { CopyRow } from "~/features/payments/components/CopyRow";
import { EpcQr } from "~/features/payments/components/EpcQr";
import {
  epcPayload,
  formatIban,
  KIND_LABEL,
  linkFillsAmount,
  methodLink,
  methodShort,
  paymentReference,
} from "~/features/payments/pay-details";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { ScreenState } from "~/features/ui/components/ScreenState";
import { SectionLabel } from "~/features/ui/components/SectionLabel";

/** The settle-up screen of the one who owes, as the web PayDialog. `from`, `to` and `amount` come from the plan. */
export function PayScreen() {
  const params = useLocalSearchParams<{
    groupId: string;
    from: string;
    to: string;
    amount: string;
  }>();
  const group = useGroup(params.groupId);
  const amount = Number(params.amount);
  if (!group.data)
    return (
      <ScreenState error={group.error} onRetry={() => void group.refetch()} />
    );
  return (
    <PayBody
      group={group.data}
      transfer={{ from: params.from, to: params.to, amount }}
    />
  );
}

function PayBody({
  group,
  transfer,
}: {
  group: GroupData;
  transfer: TransferData;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const cur = group.currency;
  const receiver = group.people.find((person) => person.id === transfer.to);
  const payer = group.people.find((person) => person.id === transfer.from);
  const name = receiver?.name ?? "them";
  const details = usePayDetails(group.id, transfer.to);
  const request = useRequestDetails();
  const save = useSaveEntry(undefined);
  const reference = paymentReference(group.name);
  const money = { minor: transfer.amount, currency: cur };
  const methods = details.data?.methods ?? [];

  function markPaid() {
    save.submit(
      {
        groupId: group.id,
        kind: "payment",
        title: `${payer?.name ?? "Someone"} paid ${name}`,
        amount: transfer.amount,
        day: localToday(),
        payers: [{ personId: transfer.from, paid: transfer.amount }],
        split: {
          mode: "exact",
          parts: [{ personId: transfer.to, value: transfer.amount }],
        },
      },
      () => {
        void notificationAsync(NotificationFeedbackType.Success);
        router.back();
      },
    );
  }

  function ask() {
    request.mutate(
      { groupId: group.id, personId: transfer.to },
      {
        onSuccess: (result) =>
          Alert.alert(
            result.sent ? "Asked" : "Asked already",
            result.sent
              ? `Split asked ${name} to add payment details.`
              : `${name} was asked today already.`,
          ),
        onError: (error) => Alert.alert("Not asked", error.message),
      },
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: `Pay ${name}`,
          headerLeft: () => (
            <TextHeaderButton label="Close" onPress={() => router.back()} />
          ),
        }}
      />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 32 },
        ]}
      >
        <CopyRow
          label="Amount"
          value={amountText(transfer.amount, cur)}
          display={formatMoney(transfer.amount, cur)}
          mono
        />
        <CopyRow label="Reference" value={reference} />

        {details.isPending ? (
          <Text style={[styles.note, { color: colors.fgSubtle }]}>
            Loading {name}&apos;s details…
          </Text>
        ) : details.error ? (
          <Text style={[styles.note, { color: colors.del }]}>
            {details.error.message}
          </Text>
        ) : methods.length === 0 ? (
          <View style={[styles.empty, { backgroundColor: colors.surface }]}>
            <Text style={[styles.body, { color: colors.fgMuted }]}>
              {details.data.status === "guest"
                ? `${name} is a guest without a Soroi account, so they cannot add payment details. Ask them how they want to be paid.`
                : details.data.status === "invited"
                  ? `${name} has not joined Split yet. Once they join, they can add payment details.`
                  : `${name} has no payment details yet.`}
            </Text>
            {details.data.status === "none" ? (
              <Button
                label={
                  receiver?.requested ? "Details requested" : "Request details"
                }
                disabled={receiver?.requested}
                busy={request.isPending}
                onPress={ask}
              />
            ) : null}
          </View>
        ) : (
          methods.map((method) => {
            const link = methodLink(method.kind, method.value, money);
            const epc =
              method.kind === "iban"
                ? epcPayload({
                    name: method.holder,
                    iban: method.value,
                    minor: transfer.amount,
                    currency: cur,
                    reference,
                  })
                : null;
            return (
              <View key={method.id} style={styles.method}>
                <SectionLabel label={KIND_LABEL[method.kind]} />
                {method.kind === "iban" ? (
                  <>
                    <CopyRow label="Account holder" value={method.holder} />
                    <CopyRow
                      label="IBAN"
                      value={method.value}
                      display={formatIban(method.value)}
                      mono
                    />
                    {epc ? (
                      <View style={styles.qr}>
                        <EpcQr text={epc} />
                        <Text style={[styles.note, { color: colors.fgSubtle }]}>
                          Show this to a banking app on another phone, or copy
                          the details above. It fills in the name, IBAN, amount
                          and reference.
                        </Text>
                      </View>
                    ) : null}
                  </>
                ) : (
                  <>
                    <CopyRow
                      label="Link"
                      value={link ?? ""}
                      display={methodShort(method.kind, method.value)}
                    />
                    <Button
                      label={`Open ${KIND_LABEL[method.kind]}`}
                      onPress={() => {
                        if (link) void Linking.openURL(link);
                      }}
                    />
                    <Text style={[styles.note, { color: colors.fgSubtle }]}>
                      {linkFillsAmount(method.kind)
                        ? "The amount is filled in."
                        : `Type ${formatMoney(transfer.amount, cur)} there.`}
                    </Text>
                  </>
                )}
              </View>
            );
          })
        )}

        <View style={styles.footer}>
          <Text style={[styles.note, { color: colors.fgSubtle }]}>
            Paid? Record it so the balances change. {name} can confirm they got
            it.
          </Text>
          <Button
            label="Mark as paid"
            kind="primary"
            busy={save.isPending}
            onPress={markPaid}
          />
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 10 },
  method: { gap: 10 },
  empty: { borderRadius: radius.panel, padding: 14, gap: 12, marginTop: 8 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  qr: { alignItems: "center", gap: 10, paddingTop: 6 },
  footer: { gap: 10, paddingTop: 16 },
});
