import { useEffect } from "react";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { hideAsync, preventAutoHideAsync } from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { setBackgroundColorAsync } from "expo-system-ui";
import { View } from "react-native";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { startSession, useSession } from "~/features/account/session";
import { NoticeLine } from "~/features/notice/components/NoticeLine";
import { startPush } from "~/features/push/push";
import { useNotificationTaps } from "~/features/push/use-notification-taps";
import { startSync } from "~/features/sync/engine";
import { useColors, useIsDark } from "~/features/theme/theme";

void preventAutoHideAsync();
void startSession();

export default function RootLayout() {
  const colors = useColors();
  const dark = useIsDark();
  const session = useSession();
  const signedIn = Boolean(session.account);
  const base = dark ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    dark,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.canvas,
      card: colors.canvas,
      text: colors.fg,
      border: colors.line,
      notification: colors.del,
    },
  };
  // The keys are the family names in `fonts`, the same on iOS and Android.
  const [loaded] = useFonts({
    "Geist-Regular": require("../../assets/fonts/Geist-Regular.ttf"),
    "Geist-Medium": require("../../assets/fonts/Geist-Medium.ttf"),
    "Geist-SemiBold": require("../../assets/fonts/Geist-SemiBold.ttf"),
    "GeistMono-Regular": require("../../assets/fonts/GeistMono-Regular.ttf"),
    "GeistMono-Medium": require("../../assets/fonts/GeistMono-Medium.ttf"),
  });
  const ready = loaded && session.account !== undefined;

  useEffect(() => {
    if (ready) void hideAsync();
  }, [ready]);

  // The window shows behind the status bar and the system navigation bar. It follows the app theme.
  useEffect(() => {
    void setBackgroundColorAsync(colors.canvas);
  }, [colors.canvas]);

  // The phone's copy shows at once; sync runs while signed in.
  const token = session.account?.token;
  useEffect(() => {
    if (!token) return;
    void startPush();
    return startSync();
  }, [token]);

  useNotificationTaps(ready && signedIn);

  if (!ready) return null;

  const formSheet = {
    presentation: "formSheet" as const,
    sheetAllowedDetents: "fitToContents" as const,
    sheetGrabberVisible: true,
    sheetCornerRadius: 16,
    contentStyle: { backgroundColor: colors.canvas },
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ThemeProvider value={theme}>
        <KeyboardProvider>
          <StatusBar style={dark ? "light" : "dark"} />
          <Stack
            screenOptions={{
              contentStyle: { backgroundColor: colors.canvas },
              headerShown: false,
            }}
          >
            <Stack.Screen name="connect" />
            <Stack.Protected guard={!signedIn}>
              <Stack.Screen name="welcome" />
            </Stack.Protected>
            <Stack.Protected guard={signedIn}>
              <Stack.Screen name="index" />
              <Stack.Screen name="c/[id]" />
              <Stack.Screen name="thread/[id]" />
              <Stack.Screen name="browse" />
              <Stack.Screen name="people" />
              <Stack.Screen name="emoji" options={{ presentation: "modal" }} />
              <Stack.Screen
                name="image"
                options={{ presentation: "fullScreenModal", animation: "fade" }}
              />
              <Stack.Screen name="message" options={formSheet} />
              <Stack.Screen
                name="settings"
                options={{ ...formSheet, sheetAllowedDetents: [0.7, 1] }}
              />
            </Stack.Protected>
          </Stack>
          <NoticeLine />
        </KeyboardProvider>
      </ThemeProvider>
    </View>
  );
}
