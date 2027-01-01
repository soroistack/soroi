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

startReports({
  name: "split-mobile",
  key: "pk_d94d6f319d83bdf2a50695a14819a7ba",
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

  // A new account must not see the cached groups of the last one.
  useEffect(() => {
    if (!signedIn) queryClient.clear();
  }, [signedIn]);

  if (!ready) return null;

  const sheet = {
    presentation: "modal" as const,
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
                <Stack.Screen name="group/[id]" options={{ title: "" }} />
                <Stack.Screen name="activity" options={{ title: "Activity" }} />
                <Stack.Screen name="expense" options={sheet} />
                <Stack.Screen name="payment" options={sheet} />
                <Stack.Screen name="pay" options={sheet} />
                <Stack.Screen
                  name="payment-details"
                  options={{ title: "Payment details" }}
                />
                <Stack.Screen name="payment-method" options={sheet} />
                <Stack.Screen
                  name="new-group"
                  options={{ ...sheet, title: "New group" }}
                />
                <Stack.Screen
                  name="group-settings"
                  options={{ ...sheet, title: "Group settings" }}
                />
                <Stack.Screen
                  name="settings"
                  options={{
                    title: "Settings",
                    presentation: "formSheet",
                    sheetAllowedDetents: [0.5, 1],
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
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
