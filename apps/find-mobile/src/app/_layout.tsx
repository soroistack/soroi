import { useEffect } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { hideAsync, preventAutoHideAsync } from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { setBackgroundColorAsync } from "expo-system-ui";
import { View } from "react-native";
import { startSession, useSession } from "~/features/account/session";
import { queryClient } from "~/features/api/queries";
import { fonts, useColors, useIsDark } from "~/features/theme/theme";
import { clearTracking } from "~/features/tracking/state";
import { stopLocal } from "~/features/tracking/tracker";
import { useOpenFix } from "~/features/tracking/use-open-fix";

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

  useOpenFix(signedIn);

  // A new account must not see the cached people of the last one.
  useEffect(() => {
    if (session.account === null) {
      queryClient.clear();
      clearTracking();
      void stopLocal();
    }
  }, [session.account]);

  if (!ready) return null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={theme}>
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
              <Stack.Screen
                name="people"
                options={{ presentation: "modal", title: "Sharing" }}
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
        </ThemeProvider>
      </QueryClientProvider>
    </View>
  );
}
