import { useEffect } from "react";
import { startReports } from "@soroi/phone-report";
import Constants from "expo-constants";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { hideAsync, preventAutoHideAsync } from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { setBackgroundColorAsync } from "expo-system-ui";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { startSession, useSession } from "~/features/account/session";
import { startSurfaces } from "~/features/live/surfaces";
import { setUpNotifications } from "~/features/push/push";
import { useNotificationTaps } from "~/features/push/use-notification-taps";
import { refreshData } from "~/features/sync/data";
import { startSyncLoop } from "~/features/sync/engine";
import { fonts, useColors, useIsDark } from "~/features/theme/theme";

startReports({
  name: "time-mobile",
  key: "pk_650d353610c0e45acd1c9d55b5fc3f0d",
  release: Constants.expoConfig?.version,
  system: `${Platform.OS} ${Platform.Version}`,
});
void preventAutoHideAsync();
void startSession();

export { ErrorScreen as ErrorBoundary } from "~/features/feedback/components/ErrorScreen";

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

  // The phone's copy shows at once. Sync, the timer surfaces and notices run while signed in.
  useEffect(() => {
    if (!signedIn) return;
    refreshData();
    const stopSync = startSyncLoop();
    const stopSurfaces = startSurfaces();
    void setUpNotifications().catch((error: unknown) =>
      console.warn("Notifications are off", error),
    );
    return () => {
      stopSync();
      stopSurfaces();
    };
  }, [signedIn]);

  useNotificationTaps(ready && signedIn);

  if (!ready) return null;

  const sheet = {
    presentation: "modal" as const,
    contentStyle: { backgroundColor: colors.canvas },
  };

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ThemeProvider value={theme}>
        <KeyboardProvider>
          <StatusBar style={dark ? "light" : "dark"} />
          <Stack
            screenOptions={{
              contentStyle: { backgroundColor: colors.canvas },
              headerTintColor: colors.fgMuted,
              headerTitleStyle: {
                fontFamily: fonts.semibold,
                fontSize: 16,
                color: colors.fg,
              },
              headerShadowVisible: false,
              headerBackButtonDisplayMode: "minimal",
              headerStyle: { backgroundColor: colors.canvas },
            }}
          >
            <Stack.Protected guard={!signedIn}>
              <Stack.Screen name="welcome" options={{ headerShown: false }} />
            </Stack.Protected>
            <Stack.Protected guard={signedIn}>
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen name="week" options={{ title: "Week" }} />
              <Stack.Screen name="questions" options={{ title: "Questions" }} />
              <Stack.Screen
                name="question/[id]"
                options={{ title: "Question" }}
              />
              <Stack.Screen name="entry" options={sheet} />
              <Stack.Screen
                name="project"
                options={{
                  presentation: "formSheet",
                  sheetAllowedDetents: [0.6, 1],
                  sheetGrabberVisible: true,
                  sheetCornerRadius: 16,
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.canvas },
                }}
              />
              <Stack.Screen
                name="settings"
                options={{
                  title: "Settings",
                  presentation: "formSheet",
                  sheetAllowedDetents: [0.6, 1],
                  sheetGrabberVisible: true,
                  sheetCornerRadius: 16,
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.canvas },
                }}
              />
            </Stack.Protected>
          </Stack>
        </KeyboardProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
