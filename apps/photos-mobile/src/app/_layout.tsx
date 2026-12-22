import { useEffect } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { hideAsync, preventAutoHideAsync } from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { setBackgroundColorAsync } from "expo-system-ui";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { startSession, useSession } from "~/features/account/session";
import { queryClient } from "~/features/api/queries";
import { startBackupLoop } from "~/features/backup/loop";
import { useBackupSettings } from "~/features/backup/settings";
import { syncBackgroundTask } from "~/features/backup/task";
import { fonts, useColors, useIsDark } from "~/features/theme/theme";

void preventAutoHideAsync();
void startSession();

export default function RootLayout() {
  const colors = useColors();
  const dark = useIsDark();
  const session = useSession();
  const signedIn = Boolean(session.account);
  const { asked, auto } = useBackupSettings();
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

  useEffect(() => {
    if (!signedIn || !asked) return;
    return startBackupLoop();
  }, [signedIn, asked]);

  useEffect(() => {
    void syncBackgroundTask(signedIn && auto);
  }, [signedIn, auto]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ThemeProvider value={theme}>
        <QueryClientProvider client={queryClient}>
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
            <Stack.Protected guard={signedIn && !asked}>
              <Stack.Screen name="setup" options={{ headerShown: false }} />
            </Stack.Protected>
            <Stack.Protected guard={signedIn && asked}>
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen name="backup" options={{ title: "Backup" }} />
              <Stack.Screen
                name="free-up"
                options={{ title: "Free up space" }}
              />
              <Stack.Screen
                name="photo/[id]"
                options={{ headerShown: false, animation: "fade" }}
              />
              <Stack.Screen
                name="settings"
                options={{
                  presentation: "formSheet",
                  sheetAllowedDetents: [0.4, 1],
                  sheetGrabberVisible: true,
                  sheetCornerRadius: 16,
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.canvas },
                }}
              />
            </Stack.Protected>
            <Stack.Screen name="connect" options={{ headerShown: false }} />
          </Stack>
        </QueryClientProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
