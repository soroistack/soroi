import { useEffect } from "react";
import {
  InstrumentSans_400Regular,
  InstrumentSans_400Regular_Italic,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
  useFonts,
} from "@expo-google-fonts/instrument-sans";
import { JetBrainsMono_400Regular } from "@expo-google-fonts/jetbrains-mono";
import { Unbounded_500Medium } from "@expo-google-fonts/unbounded";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { hideAsync, preventAutoHideAsync } from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { startSync } from "~/features/sync/sync-state";
import { fonts, useColors, useIsDark } from "~/features/theme/theme";

void preventAutoHideAsync();
void startSync();

export default function RootLayout() {
  const colors = useColors();
  const dark = useIsDark();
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
    InstrumentSans_400Regular_Italic,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    Unbounded_500Medium,
    JetBrainsMono_400Regular,
  });

  useEffect(() => {
    if (loaded) void hideAsync();
  }, [loaded]);

  if (!loaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.canvas }}>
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
            <Stack.Screen name="index" options={{ title: "Notes" }} />
            <Stack.Screen name="page/[id]" options={{ title: "" }} />
            <Stack.Screen
              name="settings"
              options={{
                title: "Settings",
                presentation: "formSheet",
                sheetAllowedDetents: [0.62, 1],
                sheetGrabberVisible: true,
                sheetCornerRadius: 24,
                headerShown: false,
                contentStyle: { backgroundColor: colors.surface },
              }}
            />
          </Stack>
        </KeyboardProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
