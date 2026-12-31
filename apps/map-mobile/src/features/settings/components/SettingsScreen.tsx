import { useState } from "react";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FeedbackForm } from "~/features/feedback/components/FeedbackForm";
import { updateSettings, useSettings } from "~/features/settings/settings";
import { fonts, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

export function SettingsScreen() {
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  const [server, setServer] = useState(settings.server);

  const row = [styles.row, { borderColor: colors.line }];
  const label = [styles.label, { color: colors.fg }];
  const hint = [styles.hint, { color: colors.fgMuted }];

  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.canvas }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <View style={styles.header}>
        <PressScale
          onPress={() => router.back()}
          hitSlop={10}
          accessibilityLabel="Back"
        >
          <Feather name="arrow-left" size={22} color={colors.fgMuted} />
        </PressScale>
        <Text style={[styles.title, { color: colors.fg }]}>Settings</Text>
      </View>

      <View style={row}>
        <View style={styles.texts}>
          <Text style={label}>Traffic</Text>
          <Text style={hint}>
            Slow roads in orange, jams in red. Tallinn only, measured from
            moving buses.
          </Text>
        </View>
        <Switch
          value={settings.layers.traffic}
          onValueChange={(traffic) =>
            updateSettings({ layers: { ...settings.layers, traffic } })
          }
        />
      </View>

      <View style={row}>
        <View style={styles.texts}>
          <Text style={label}>Buses and trams</Text>
          <Text style={hint}>
            Where each one is now, with its line number. Tallinn only.
          </Text>
        </View>
        <Switch
          value={settings.layers.buses}
          onValueChange={(buses) =>
            updateSettings({ layers: { ...settings.layers, buses } })
          }
        />
      </View>

      <View style={row}>
        <View style={styles.texts}>
          <Text style={label}>Voice guidance</Text>
          <Text style={hint}>Speaks the next turn while you drive.</Text>
        </View>
        <Switch
          value={settings.voice}
          onValueChange={(voice) => updateSettings({ voice })}
        />
      </View>

      <View style={row}>
        <View style={styles.texts}>
          <Text style={label}>Language</Text>
          <Text style={hint}>For turn instructions and the voice.</Text>
        </View>
        <View style={[styles.segments, { backgroundColor: colors.raised }]}>
          {(["et", "en"] as const).map((lang) => (
            <PressScale
              key={lang}
              onPress={() => updateSettings({ lang })}
              style={[
                styles.segment,
                settings.lang === lang && { backgroundColor: colors.surface },
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  {
                    color: settings.lang === lang ? colors.fg : colors.fgMuted,
                  },
                ]}
              >
                {lang === "et" ? "Eesti" : "English"}
              </Text>
            </PressScale>
          ))}
        </View>
      </View>

      <View style={row}>
        <View style={styles.texts}>
          <Text style={label}>Share my speed</Text>
          <Text style={hint}>
            While you drive, sends your position and time without your name.
            Other drivers then see slow traffic.
          </Text>
        </View>
        <Switch
          value={settings.shareSpeed}
          onValueChange={(shareSpeed) => updateSettings({ shareSpeed })}
        />
      </View>

      <View style={[row, styles.column]}>
        <Text style={label}>Map server</Text>
        <TextInput
          value={server}
          onChangeText={setServer}
          onEndEditing={() =>
            updateSettings({ server: server.trim().replace(/\/$/, "") })
          }
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={[
            styles.input,
            {
              color: colors.fg,
              backgroundColor: colors.surface,
              borderColor: colors.line,
            },
          ]}
        />
        <Text style={hint}>Restart the app after you change it.</Text>
      </View>

      <View style={[row, styles.column]}>
        <Text style={label}>Feedback</Text>
        <FeedbackForm />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 4 },
  header: { flexDirection: "row", alignItems: "center", gap: 14, height: 54 },
  title: { fontFamily: fonts.semibold, fontSize: 22 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  column: { flexDirection: "column", alignItems: "stretch", gap: 8 },
  texts: { flex: 1 },
  label: { fontFamily: fonts.medium, fontSize: 16 },
  hint: { fontFamily: fonts.body, fontSize: 14, marginTop: 2 },
  segments: { flexDirection: "row", borderRadius: 10, padding: 3, gap: 3 },
  segment: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  segmentText: { fontFamily: fonts.medium, fontSize: 14 },
  input: {
    fontFamily: fonts.body,
    fontSize: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
  },
});
