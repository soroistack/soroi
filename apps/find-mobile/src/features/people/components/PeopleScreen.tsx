import type { Shares } from "~/features/api/types";
import type { StartResult } from "~/features/tracking/tracker";
import { useState } from "react";
import { getStringAsync } from "expo-clipboard";
import {
  Alert,
  Linking,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  queryClient,
  useAcceptInvite,
  useCreateInvite,
  useHide,
  useShares,
  useStopSharing,
} from "~/features/api/queries";
import { ContactRow } from "~/features/people/components/ContactRow";
import { inviteCode } from "~/features/people/invite-code";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { isSharing, useSharingOn } from "~/features/tracking/state";
import { startSharing, stopSharing } from "~/features/tracking/tracker";
import { Button } from "~/features/ui/components/Button";
import { ScreenState } from "~/features/ui/components/ScreenState";
import { SectionLabel } from "~/features/ui/components/SectionLabel";

const DENIED: Record<Exclude<StartResult, "on">, string> = {
  "no-location": "Find needs your location. Allow it in the phone settings.",
  "no-background":
    "Pick Always Allow (iPhone) or Allow all the time (Android), so Find can send your location while the app is closed.",
};

/** Your own sharing: on or off, who sees you, invites, and whom you see. */
export function PeopleScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const shares = useShares();
  const sharing = useSharingOn();
  const [switching, setSwitching] = useState(false);
  const [denied, setDenied] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const [shareBack, setShareBack] = useState(false);
  const invite = useCreateInvite();
  const accept = useAcceptInvite();
  const stop = useStopSharing();
  const hide = useHide();

  async function toggle(on: boolean) {
    setSwitching(true);
    setDenied(null);
    try {
      if (on) {
        const result = await startSharing();
        if (result !== "on") setDenied(DENIED[result]);
      } else await stopSharing();
      queryClient.setQueryData<Shares>(
        ["shares"],
        (old) => old && { ...old, paused: !isSharing(), live: isSharing() },
      );
      void queryClient.invalidateQueries({ queryKey: ["shares"] });
    } catch (error) {
      Alert.alert(
        "Could not change sharing",
        error instanceof Error ? error.message : "Try again.",
      );
    } finally {
      setSwitching(false);
    }
  }

  async function sendInvite() {
    try {
      const { url } = await invite.mutateAsync();
      await Share.share({
        message: `See where I am in Soroi Find: ${url}`,
      });
    } catch (error) {
      Alert.alert(
        "Could not make a link",
        error instanceof Error ? error.message : "Try again.",
      );
    }
  }

  async function acceptLink(text: string) {
    const code = inviteCode(text);
    if (!code) {
      Alert.alert("Not an invite", "Paste the whole link you got.");
      return;
    }
    try {
      const { owner } = await accept.mutateAsync({ code, shareBack });
      setLink("");
      Alert.alert(
        `You can see ${owner.name}`,
        shareBack && !sharing
          ? "Turn on your location above, so they can see you too."
          : "They show on the map.",
      );
    } catch (error) {
      Alert.alert(
        "Could not accept",
        error instanceof Error ? error.message : "Try again.",
      );
    }
  }

  async function paste() {
    const text = await getStringAsync();
    setLink(text);
    if (inviteCode(text)) await acceptLink(text);
  }

  if (!shares.data)
    return (
      <ScreenState error={shares.error} onRetry={() => void shares.refetch()} />
    );

  const { sharingWith, seeing } = shares.data;
  // The server can still show a location when this phone is off: it did not hear the "off",
  // another phone shares, or the app was installed again.
  const on = (sharing || shares.data.live) && !shares.data.paused;

  return (
    <ScrollView
      style={{ backgroundColor: colors.canvas }}
      contentContainerStyle={[
        styles.page,
        { paddingBottom: insets.bottom + 24 },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.block, { backgroundColor: colors.surface }]}>
        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={[styles.strong, { color: colors.fg }]}>
              Share my location
            </Text>
            <Text style={[styles.muted, { color: colors.fgMuted }]}>
              {!on
                ? "Off. Nobody sees where you are."
                : sharing
                  ? "Sent when you move, and when someone opens the map."
                  : "Not sent from this phone, but people still see your last location. Turn off to remove it."}
            </Text>
          </View>
          <Switch
            value={on}
            disabled={switching}
            onValueChange={(value) => void toggle(value)}
            trackColor={{ true: colors.accent, false: colors.raised }}
          />
        </View>
        {denied ? (
          <View style={styles.denied}>
            <Text style={[styles.muted, { color: colors.del }]}>{denied}</Text>
            <Button
              label="Open settings"
              onPress={() => void Linking.openSettings()}
            />
          </View>
        ) : null}
      </View>

      <SectionLabel
        label="People who see you"
        value={String(sharingWith.length)}
      />
      {sharingWith.map((contact) => (
        <ContactRow
          key={contact.id}
          contact={contact}
          action="Stop"
          busy={stop.isPending}
          onAction={() => stop.mutate(contact.id)}
        />
      ))}
      <View style={styles.gap}>
        <Button
          label="Invite someone"
          kind="primary"
          busy={invite.isPending}
          onPress={() => void sendInvite()}
        />
        <Text style={[styles.muted, { color: colors.fgSubtle }]}>
          The link works once, for 7 days. Whoever opens it first sees you.
        </Text>
      </View>

      <SectionLabel label="People you see" value={String(seeing.length)} />
      {seeing.length === 0 ? (
        <Text style={[styles.muted, { color: colors.fgMuted }]}>
          Nobody yet. Ask someone to send you an invite.
        </Text>
      ) : null}
      {seeing.map((contact) => (
        <ContactRow
          key={contact.id}
          contact={contact}
          action="Hide"
          busy={hide.isPending}
          onAction={() => hide.mutate(contact.id)}
        />
      ))}

      <SectionLabel label="Got an invite?" />
      <View style={styles.gap}>
        <TextInput
          value={link}
          onChangeText={setLink}
          placeholder="Paste the link"
          placeholderTextColor={colors.fgSubtle}
          autoCapitalize="none"
          autoCorrect={false}
          onSubmitEditing={() => void acceptLink(link)}
          style={[
            styles.input,
            { backgroundColor: colors.raised, color: colors.fg },
          ]}
        />
        <View style={styles.switchRow}>
          <Text style={[styles.muted, styles.switchText, { color: colors.fg }]}>
            Share my location back
          </Text>
          <Switch
            value={shareBack}
            onValueChange={setShareBack}
            trackColor={{ true: colors.accent, false: colors.raised }}
          />
        </View>
        <View style={styles.buttons}>
          <Button label="Paste" grow onPress={() => void paste()} />
          <Button
            label="Accept"
            kind="primary"
            grow
            busy={accept.isPending}
            disabled={!link.trim()}
            onPress={() => void acceptLink(link)}
          />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 16, paddingTop: 8 },
  block: { borderRadius: radius.panel, padding: 14, gap: 12 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  switchText: { flex: 1, gap: 2 },
  strong: { fontFamily: fonts.medium, fontSize: 15 },
  muted: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  denied: { gap: 10 },
  gap: { gap: 10, paddingTop: 6 },
  input: {
    height: 44,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    fontFamily: fonts.body,
    fontSize: 15,
  },
  buttons: { flexDirection: "row", gap: 10 },
});
