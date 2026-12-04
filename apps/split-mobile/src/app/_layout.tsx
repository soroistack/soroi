import { useEffect } from "react";
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
  useFonts,
} from "@expo-google-fonts/instrument-sans";
import { Unbounded_500Medium } from "@expo-google-fonts/unbounded";
import { QueryClientProvider } from "@tanstack/react-query";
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
      notification: colors.danger,
    },
  };
  // The keys are the family names in `fonts`, the same on iOS and Android.
  const [loaded] = useFonts({
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    Unbounded_500Medium,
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
                headerTintColor: colors.accent,
                headerTitleStyle: {
                  fontFamily: fonts.semibold,
                  color: colors.fg,
                },
                headerLargeTitleStyle: {
                  fontFamily: fonts.display,
                  color: colors.fg,
                },
                headerShadowVisible: false,
                headerBackButtonDisplayMode: "minimal",
                headerStyle: {
                  backgroundColor:
                    Platform.OS === "ios" ? "transparent" : colors.canvas,
                },
              }}
            >
              <Stack.Protected guard={!signedIn}>
                <Stack.Screen name="welcome" options={{ headerShown: false }} />
              </Stack.Protected>
              <Stack.Protected guard={signedIn}>
                <Stack.Screen name="index" options={{ title: "Split" }} />
                <Stack.Screen name="group/[id]" options={{ title: "" }} />
                <Stack.Screen name="activity" options={{ title: "Activity" }} />
                <Stack.Screen name="expense" options={sheet} />
                <Stack.Screen name="payment" options={sheet} />
                <Stack.Screen
                  name="new-group"
                  options={{ ...sheet, title: "New group" }}
                />
                <Stack.Screen
                  name="people"
                  options={{ ...sheet, title: "People" }}
                />
                <Stack.Screen
                  name="settings"
                  options={{
                    title: "Settings",
                    presentation: "formSheet",
                    sheetAllowedDetents: [0.5, 1],
                    sheetGrabberVisible: true,
                    sheetCornerRadius: 24,
                    headerShown: false,
                    contentStyle: { backgroundColor: colors.surface },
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
