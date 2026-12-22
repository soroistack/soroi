import type { ExpenseForm } from "~/features/expense/use-expense-form";
import type { ReceiptRow } from "~/features/expense/use-receipt";
import { getStringAsync } from "expo-clipboard";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { AMOUNT_KEYBOARD } from "~/features/expense/keyboard";
import { useReceipt } from "~/features/expense/use-receipt";
import { amountText, formatMoney } from "~/features/money/amount";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Field } from "~/features/ui/components/Field";
import { Icon } from "~/features/ui/components/Icon";
import { TextButton } from "~/features/ui/components/TextButton";

/** Text copied from an order or a receipt fills the title, the amount and the note, as on the web. */
export function PasteSection({ form }: { form: ExpenseForm }) {
  const colors = useColors();
  const { currency } = form.group;
  const {
    text,
    setText,
    receipt,
    rows,
    amounts,
    sum,
    unread,
    matches,
    fill,
    change,
  } = useReceipt(form);

  if (!receipt || !rows.length)
    return (
      <View style={styles.section}>
        <Field
          label="Order or receipt text"
          placeholder="Copy the whole order from Wolt, Bolt Food or a shop and paste it here"
          value={text}
          onChangeText={setText}
          multiline
          autoCorrect={false}
          style={styles.text}
        />
        {receipt ? (
          <Text style={[styles.status, { color: colors.del }]}>
            {receipt.total
              ? "Found only the total, no items."
              : "Found no prices in this text."}
          </Text>
        ) : null}
        <Button
          label={text.trim() ? "Fill in" : "Paste from clipboard"}
          onPress={() => {
            if (text.trim()) fill();
            else void getStringAsync().then(fill);
          }}
        />
      </View>
    );

  const money = (minor: number) => formatMoney(minor, currency);
  const input = { color: colors.fg, backgroundColor: colors.surface };
  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text style={[styles.label, { color: colors.fgMuted }]}>Lines</Text>
        <TextButton label="Paste again" onPress={() => change([])} />
      </View>
      <View style={styles.rows}>
        {rows.map((row, i) => {
          const set = (patch: Partial<ReceiptRow>) =>
            change(
              rows.map((old, j) => (i === j ? { ...old, ...patch } : old)),
            );
          return (
            <View key={i} style={styles.row}>
              <TextInput
                value={row.name}
                onChangeText={(name) => set({ name })}
                accessibilityLabel={`Name of line ${i + 1}`}
                selectionColor={colors.accent}
                style={[styles.input, styles.name, input]}
              />
              <TextInput
                value={row.amount}
                onChangeText={(amount) => set({ amount })}
                accessibilityLabel={`Price of line ${i + 1}`}
                keyboardType={AMOUNT_KEYBOARD}
                selectionColor={colors.accent}
                style={[
                  styles.input,
                  styles.amount,
                  input,
                  amounts[i] === null && { backgroundColor: colors.delSoft },
                ]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${row.name}`}
                hitSlop={8}
                onPress={() => change(rows.filter((_, j) => i !== j))}
              >
                <Icon name="close" color={colors.fgSubtle} size={16} />
              </Pressable>
            </View>
          );
        })}
      </View>
      <Text
        style={[
          styles.status,
          { color: matches ? colors.fgSubtle : colors.del },
        ]}
      >
        {unread
          ? "Fix the marked price."
          : !matches
            ? `The lines add up to ${money(sum)}, not to the amount.`
            : receipt.total === null
              ? "Found no total, so the amount is the sum of the lines."
              : "The lines add up to the amount."}
      </Text>
      {!unread && !matches && sum > 0 ? (
        <View style={styles.fix}>
          <TextButton
            label={`Use ${money(sum)}`}
            onPress={() => form.setAmount(amountText(sum, currency))}
          />
        </View>
      ) : null}
      {receipt.otherCurrency ? (
        <Text style={[styles.status, { color: colors.del }]}>
          The text is in {receipt.otherCurrency}, but this group uses {currency}
          . Convert the amount yourself.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  text: { minHeight: 110, paddingTop: 12, textAlignVertical: "top" },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  rows: { gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: { height: 40, borderRadius: radius.control, paddingHorizontal: 10 },
  name: { flex: 1, fontFamily: fonts.body, fontSize: 15 },
  amount: {
    width: 88,
    textAlign: "right",
    fontFamily: fonts.mono,
    fontSize: 15,
  },
  status: { fontFamily: fonts.body, fontSize: 13, textAlign: "right" },
  fix: { alignItems: "flex-end" },
});
