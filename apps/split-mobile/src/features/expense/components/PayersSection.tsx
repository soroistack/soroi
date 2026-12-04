import type { ExpenseForm } from "~/features/expense/use-expense-form";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { AMOUNT_KEYBOARD } from "~/features/expense/keyboard";
import { formatMoney } from "~/features/money/amount";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Choice } from "~/features/ui/components/Choice";

export function PayersSection({ form }: { form: ExpenseForm }) {
  const colors = useColors();
  const { group } = form;
  const name = (person: { name: string; isYou: boolean }) =>
    person.isYou ? `${person.name} (you)` : person.name;
  const left = (form.total ?? 0) - form.paidSum;

  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text style={[styles.label, { color: colors.fgMuted }]}>Paid by</Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => form.setSeveral(!form.several)}
        >
          <Text style={[styles.link, { color: colors.accent }]}>
            {form.several ? "One person paid" : "Several people paid"}
          </Text>
        </Pressable>
      </View>
      {form.several ? (
        <>
          {group.people.map((person) => (
            <View key={person.id} style={styles.row}>
              <Text
                numberOfLines={1}
                style={[styles.name, { color: colors.fg }]}
              >
                {name(person)}
              </Text>
              <TextInput
                value={form.paid[person.id] ?? ""}
                onChangeText={(text) =>
                  form.setPaid({ ...form.paid, [person.id]: text })
                }
                placeholder="0.00"
                placeholderTextColor={colors.fgSubtle}
                keyboardType={AMOUNT_KEYBOARD}
                accessibilityLabel={`${person.name} paid`}
                style={[
                  styles.input,
                  {
                    color: colors.fg,
                    backgroundColor: colors.surface,
                    borderColor: colors.line,
                  },
                ]}
              />
            </View>
          ))}
          <Text
            style={[
              styles.status,
              { color: left === 0 ? colors.fgSubtle : colors.del },
            ]}
          >
            {left === 0
              ? "Adds up."
              : left > 0
                ? `${formatMoney(left, group.currency)} not paid by anyone yet`
                : `${formatMoney(-left, group.currency)} more than the total`}
          </Text>
        </>
      ) : (
        <View style={styles.choices}>
          {group.people.map((person) => (
            <Choice
              key={person.id}
              label={name(person)}
              selected={form.payer === person.id}
              onPress={() => form.setPayer(person.id)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  head: { flexDirection: "row", justifyContent: "space-between" },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  link: { fontFamily: fonts.medium, fontSize: 13 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { flex: 1, fontFamily: fonts.body, fontSize: 15 },
  input: {
    width: 120,
    height: 40,
    borderRadius: radius.control,
    borderWidth: 1,
    paddingHorizontal: 10,
    textAlign: "right",
    fontFamily: fonts.mono,
    fontSize: 15,
  },
  status: { fontFamily: fonts.body, fontSize: 13, textAlign: "right" },
});
