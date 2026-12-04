import type { ExpenseForm } from "~/features/expense/use-expense-form";
import type { SplitMode } from "~/features/money/split";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { formatMoney } from "~/features/money/amount";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { Segmented } from "~/features/ui/components/Segmented";

const MODES: readonly (readonly [SplitMode, string])[] = [
  ["equal", "Equally"],
  ["exact", "Amounts"],
  ["percent", "Percent"],
  ["shares", "Shares"],
];

// The same status lines as the web SplitField.
function statusOf(form: ExpenseForm) {
  const money = (minor: number) => formatMoney(minor, form.group.currency);
  if (form.mode === "exact" && form.total) {
    const left = form.total - form.partSum;
    return left === 0
      ? { text: "Adds up.", bad: false }
      : left > 0
        ? { text: `${money(left)} left to give out`, bad: true }
        : { text: `${money(-left)} more than the total`, bad: true };
  }
  if (form.mode === "percent") {
    const left = Math.round((100 - form.partSum) * 10_000) / 10_000;
    return left === 0
      ? { text: "Adds up to 100%.", bad: false }
      : {
          text: `${Math.abs(left)}% ${left > 0 ? "left" : "too much"}`,
          bad: true,
        };
  }
  return null;
}

export function SplitSection({ form }: { form: ExpenseForm }) {
  const colors = useColors();
  const { group, mode } = form;
  const status = statusOf(form);

  return (
    <View style={styles.section}>
      <Text style={[styles.label, { color: colors.fgMuted }]}>Split</Text>
      <Segmented options={MODES} value={mode} onChange={form.changeMode} />
      <View style={styles.rows}>
        {group.people.map((person) => {
          const included = form.included.has(person.id);
          // Typed amounts show even before they add up to the total.
          const owed =
            mode === "exact"
              ? form.parts.find((row) => row.personId === person.id)?.value
              : form.owedOf.get(person.id);
          const name = person.isYou ? `${person.name} (you)` : person.name;
          return (
            <View key={person.id} style={styles.row}>
              {mode === "equal" ? (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: included }}
                  onPress={() => {
                    const next = new Set(form.included);
                    if (included) next.delete(person.id);
                    else next.add(person.id);
                    form.setIncluded(next);
                  }}
                  style={styles.check}
                >
                  <View
                    style={[
                      styles.box,
                      included
                        ? {
                            backgroundColor: colors.accent,
                            borderColor: colors.accent,
                          }
                        : { borderColor: colors.lineStrong },
                    ]}
                  >
                    {included ? (
                      <Icon name="check" color={colors.accentInk} size={14} />
                    ) : null}
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.name,
                      { color: included ? colors.fg : colors.fgSubtle },
                    ]}
                  >
                    {name}
                  </Text>
                </Pressable>
              ) : (
                <>
                  <Text
                    numberOfLines={1}
                    style={[styles.name, { color: colors.fg }]}
                  >
                    {name}
                  </Text>
                  <TextInput
                    value={form.values[person.id] ?? ""}
                    onChangeText={(text) =>
                      form.setValues({ ...form.values, [person.id]: text })
                    }
                    placeholder={mode === "exact" ? "0.00" : "0"}
                    placeholderTextColor={colors.fgSubtle}
                    keyboardType="decimal-pad"
                    accessibilityLabel={`${MODES.find(([key]) => key === mode)?.[1]} for ${person.name}`}
                    style={[
                      styles.input,
                      {
                        color: colors.fg,
                        backgroundColor: colors.surface,
                        borderColor: colors.line,
                      },
                    ]}
                  />
                  {mode === "percent" ? (
                    <Text style={[styles.unit, { color: colors.fgSubtle }]}>
                      %
                    </Text>
                  ) : null}
                </>
              )}
              <Text style={[styles.owed, { color: colors.fgSubtle }]}>
                {owed !== undefined ? formatMoney(owed, group.currency) : ""}
              </Text>
            </View>
          );
        })}
      </View>
      {status ? (
        <Text
          style={[
            styles.status,
            { color: status.bad ? colors.del : colors.fgSubtle },
          ]}
        >
          {status.text}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  rows: { gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 42 },
  check: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 42,
  },
  box: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  name: { flex: 1, fontFamily: fonts.body, fontSize: 15 },
  input: {
    width: 96,
    height: 40,
    borderRadius: radius.control,
    borderWidth: 1,
    paddingHorizontal: 10,
    textAlign: "right",
    fontFamily: fonts.mono,
    fontSize: 15,
  },
  unit: { fontFamily: fonts.body, fontSize: 15, marginLeft: -4 },
  owed: {
    width: 84,
    textAlign: "right",
    fontFamily: fonts.mono,
    fontSize: 13,
  },
  status: { fontFamily: fonts.body, fontSize: 13, textAlign: "right" },
});
