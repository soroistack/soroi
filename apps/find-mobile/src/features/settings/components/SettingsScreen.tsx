import type { DayLog } from "~/features/tracking/state";
import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { signOut, useSession } from "~/features/account/session";
import { isApiError } from "~/features/api/client";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { dayLogs, pushState } from "~/features/tracking/state";
import { forgetTracking } from "~/features/tracking/tracker";
import { Button } from "~/features/ui/components/Button";
import { SectionLabel } from "~/features/ui/components/SectionLabel";

const PUSH_TEXT = {
  on: "On. A viewer who opens the map gets a fresh location from this phone.",
  off: "Off. Turn on your location to allow it.",
  "no-project":
    "Off. This build has no push setup, so viewers see the last move.",
  failed: "Off. The phone could not get a push token. Try again later.",
};

const COLUMNS: [keyof DayLog, string][] = [
  ["wakes", "wake"],
  ["fixes", "fix"],
  ["preciseFixes", "gps"],
  ["uploads", "sent"],
  ["pings", "ping"],
];

export function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { account } = useSession();
  const [busy, setBusy] = useState(false);
  const days = dayLogs().slice(0, 7);

  function confirmSignOut() {
    Alert.alert(
      "Sign out?",
      "Your location stops and the server forgets it. Shares stay.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign out",
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            try {
              await forgetTracking();
            } catch (error) {
              // A refused token signs the phone out by itself.
              if (!isApiError(error, "unauthorized"))
                Alert.alert(
                  "Could not sign out",
                  "Soroi did not answer, so people may still see your last location. Try again with a network.",
                );
              setBusy(false);
              return;
            }
            await signOut();
          },
        },
      ],
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.canvas }}
      contentContainerStyle={[
        styles.page,
        { paddingBottom: insets.bottom + 24 },
      ]}
    >
      <Text style={[styles.title, { color: colors.fg }]}>Settings</Text>

      <SectionLabel label="Account" />
      <Text style={[styles.body, { color: colors.fg }]}>{account?.email}</Text>

      <SectionLabel label="Fresh location on request" />
      <Text style={[styles.body, { color: colors.fgMuted }]}>
        {PUSH_TEXT[pushState()]}
      </Text>

      <SectionLabel label="Battery log" value="per day" />
      <View style={[styles.table, { backgroundColor: colors.surface }]}>
        <View style={styles.tableRow}>
          <Text style={[styles.day, styles.head, { color: colors.fgSubtle }]}>
            day
          </Text>
          {COLUMNS.map(([key, label]) => (
            <Text
              key={key}
              style={[styles.cell, styles.head, { color: colors.fgSubtle }]}
            >
              {label}
            </Text>
          ))}
        </View>
        {days.map(([day, log]) => (
          <View key={day} style={styles.tableRow}>
            <Text style={[styles.day, { color: colors.fgMuted }]}>
              {day.slice(5)}
            </Text>
            {COLUMNS.map(([key]) => (
              <Text key={key} style={[styles.cell, { color: colors.fg }]}>
                {log[key]}
              </Text>
            ))}
          </View>
        ))}
        {days.length === 0 ? (
          <Text style={[styles.body, { color: colors.fgMuted }]}>
            Nothing yet. The counts start when you share your location.
          </Text>
        ) : null}
      </View>
      <Text style={[styles.note, { color: colors.fgSubtle }]}>
        wake: the system woke the app. fix: Wi-Fi or cell location. gps: a
        precise fix for a viewer. sent: uploads. ping: requests from viewers.
      </Text>

      <View style={styles.actions}>
        <Button
          label="Sign out"
          kind="danger"
          busy={busy}
          onPress={confirmSignOut}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 16, paddingTop: 20 },
  title: { fontFamily: fonts.semibold, fontSize: 20 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  table: { borderRadius: radius.panel, padding: 12, gap: 6 },
  tableRow: { flexDirection: "row" },
  head: { fontFamily: fonts.medium },
  day: { width: 56, fontFamily: fonts.mono, fontSize: 13 },
  cell: { flex: 1, textAlign: "right", fontFamily: fonts.mono, fontSize: 13 },
  note: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, paddingTop: 8 },
  actions: { paddingTop: 28 },
});
