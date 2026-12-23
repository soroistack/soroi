import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "~/features/account/session";
import { useSignOutWaits } from "~/features/account/sign-outs";
import { useConnect } from "~/features/account/use-connect";
import { easeOut, fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";

const LOGO = require("../../../../assets/icon.png");

const enter = (step: number) =>
  FadeInDown.duration(320)
    .delay(80 + step * 70)
    .easing(easeOut);

/** Shown while signed out. Calendar keeps events on the server, because other people share calendars. */
export function WelcomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { connect, connecting } = useConnect();
  const { expired } = useSession();
  const signOutWaits = useSignOutWaits();

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: colors.canvas,
          paddingTop: insets.top + 48,
          paddingBottom: insets.bottom + 24,
        },
      ]}
    >
      <View style={styles.intro}>
        <Animated.Image entering={enter(0)} source={LOGO} style={styles.logo} />
        <Animated.Text
          entering={enter(1)}
          style={[styles.title, { color: colors.fg }]}
        >
          Calendar
        </Animated.Text>
        <Animated.Text
          entering={enter(2)}
          style={[styles.body, { color: colors.fgMuted }]}
        >
          Your calendars, the ones others share with you, birthdays and dated
          Notes pages. The same as on calendar.soroi.dev.
        </Animated.Text>
      </View>

      <Animated.View entering={enter(3)} style={styles.actions}>
        {expired ? (
          <Text style={[styles.note, { color: colors.del }]}>
            Your sign-in has expired. Sign in again.
          </Text>
        ) : null}
        {signOutWaits ? (
          <Text style={[styles.note, { color: colors.fgMuted }]}>
            You are signed out on this phone. Soroi did not answer, so the app
            ends this sign-in on the server at the next connection.
          </Text>
        ) : null}
        <Button
          label="Sign in with Soroi"
          kind="primary"
          busy={connecting}
          onPress={() => void connect()}
        />
        <Text style={[styles.note, { color: colors.fgSubtle }]}>
          Sign-in opens in your browser and comes back here.
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 24, justifyContent: "space-between" },
  intro: { gap: 14 },
  logo: { width: 48, height: 48, borderRadius: radius.panel, marginBottom: 8 },
  title: { fontFamily: fonts.semibold, fontSize: 28 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  actions: { gap: 12 },
  note: { fontFamily: fonts.body, fontSize: 13, textAlign: "center" },
});
