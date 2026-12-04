import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "~/features/account/session";
import { useConnect } from "~/features/account/use-connect";
import { easeOut, fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { Icon } from "~/features/ui/components/Icon";

const enter = (step: number) =>
  FadeInDown.duration(320)
    .delay(80 + step * 70)
    .easing(easeOut);

/** Shown while signed out. Split keeps groups on the server, because other people share them. */
export function WelcomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { connect, connecting } = useConnect();
  const { expired } = useSession();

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
        <Animated.View
          entering={enter(0)}
          style={[styles.badge, { backgroundColor: colors.accentSoft }]}
        >
          <Icon name="payment" color={colors.accent} size={30} />
        </Animated.View>
        <Animated.Text
          entering={enter(1)}
          style={[styles.title, { color: colors.fg }]}
        >
          Split
        </Animated.Text>
        <Animated.Text
          entering={enter(2)}
          style={[styles.body, { color: colors.fgMuted }]}
        >
          Shared costs of trips, flats and teams. Add an expense where you pay,
          and see who owes whom, the same as on split.soroi.dev.
        </Animated.Text>
      </View>

      <Animated.View entering={enter(3)} style={styles.actions}>
        {expired ? (
          <Text style={[styles.note, { color: colors.danger }]}>
            Your sign-in has expired. Sign in again.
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
  badge: {
    width: 64,
    height: 64,
    borderRadius: radius.panel,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  title: { fontFamily: fonts.display, fontSize: 36, lineHeight: 44 },
  body: { fontFamily: fonts.body, fontSize: 17, lineHeight: 26 },
  actions: { gap: 12 },
  note: { fontFamily: fonts.body, fontSize: 13, textAlign: "center" },
});
