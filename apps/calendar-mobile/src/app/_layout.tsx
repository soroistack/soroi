import { useEffect } from "react";
import { startReports } from "@soroi/phone-report";
import { QueryClientProvider } from "@tanstack/react-query";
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
import { queryClient } from "~/features/api/queries";
import { fonts, useColors, useIsDark } from "~/features/theme/theme";
import { clearWidget } from "~/features/widget/sync";

startReports({
  name: "calendar-mobile",
  key: "pk_8f86b9593fa07e2d510c24080dba391e",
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

  // A new account must not see the cached calendars of the last one, in the app or on the widget.
  // undefined means SecureStore is still being read, so it is not a sign-out yet.
  const signedOut = session.account === null;
  useEffect(() => {
    if (!signedOut) return;
    queryClient.clear();
    clearWidget();
  }, [signedOut]);

  if (!ready) return null;

  const sheet = {
    presentation: "modal" as const,
    contentStyle: { backgroundColor: colors.canvas },
  };
  const formSheet = {
    presentation: "formSheet" as const,
    sheetAllowedDetents: [0.6, 1],
    sheetGrabberVisible: true,
    sheetCornerRadius: 16,
    headerShown: false,
    contentStyle: { backgroundColor: colors.canvas },
  };

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.canvas }}>
      <QueryClientProvider client={queryClient}>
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
                <Stack.Screen name="event" options={sheet} />
                <Stack.Screen name="calendars" options={formSheet} />
                <Stack.Screen name="settings" options={formSheet} />
              </Stack.Protected>
            </Stack>
          </KeyboardProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
