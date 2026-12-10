import { selectionAsync } from "expo-haptics";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IssueNotice } from "~/features/alarms/components/IssueNotice";
import { useAlarmIssues } from "~/features/alarms/permissions";
import { palettes, themeChoices } from "~/features/theme/palettes";
import {
  fonts,
  radius,
  setThemeChoice,
  useColors,
  useThemeChoice,
} from "~/features/theme/theme";
import { Icon } from "~/features/ui/components/Icon";
import { SectionLabel } from "~/features/ui/components/SectionLabel";

/** Small swatches of the canvas and accent, so each theme shows how it looks. */
function Swatch({ choice }: { choice: (typeof themeChoices)[number][0] }) {
  const names = choice === "system" ? (["dawn", "pine"] as const) : [choice];
  return (
    <View style={styles.swatches}>
      {names.map((name) => (
        <View
          key={name}
          style={[styles.swatch, { backgroundColor: palettes[name].canvas }]}
        >
          <View
            style={[styles.dot, { backgroundColor: palettes[name].accent }]}
          />
        </View>
      ))}
    </View>
  );
}

export function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const choice = useThemeChoice();
  const { issues, refresh } = useAlarmIssues();

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingBottom: insets.bottom + 32 },
      ]}
    >
      <Text style={[styles.title, { color: colors.fg }]}>Settings</Text>

      <SectionLabel label="Theme" />
      <View style={[styles.list, { backgroundColor: colors.surface }]}>
        {themeChoices.map(([key, name]) => {
          const on = key === choice;
          return (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => {
                void selectionAsync();
                setThemeChoice(key);
              }}
              style={({ pressed }) => [
                styles.option,
                (on || pressed) && { backgroundColor: colors.selected },
              ]}
            >
              <Swatch choice={key} />
              <Text style={[styles.optionLabel, { color: colors.fg }]}>
                {name}
              </Text>
              {on ? (
                <Icon name="check" color={colors.accent} size={18} />
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <SectionLabel label="Ringing" />
      {issues.length > 0 ? (
        <View style={styles.issues}>
          {issues.map((issue) => (
            <IssueNotice key={issue.key} issue={issue} onFixed={refresh} />
          ))}
        </View>
      ) : (
        <Text style={[styles.note, { color: colors.fgMuted }]}>
          Alarms ring on the minute, also when the phone is locked, silent or in
          power saving.
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 20 },
  title: { fontFamily: fonts.semibold, fontSize: 18 },
  list: { borderRadius: radius.panel, padding: 4 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: radius.control,
  },
  optionLabel: { flex: 1, fontFamily: fonts.body, fontSize: 15 },
  swatches: { flexDirection: "row", gap: 4 },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: radius.chip,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  issues: { gap: 8 },
  note: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
});
