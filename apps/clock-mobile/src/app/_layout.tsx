import { useEffect } from "react";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { hideAsync, preventAutoHideAsync } from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { setBackgroundColorAsync } from "expo-system-ui";
import { AppState } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { reconcileAlarms } from "~/features/alarms/store";
import {
  fonts,
  useColors,
  useIsDark,
  useSyncRingTheme,
} from "~/features/theme/theme";

void preventAutoHideAsync();

export default function RootLayout() {
  const colors = useColors();
  const dark = useIsDark();
  useSyncRingTheme();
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
      border: colors.canvas,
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

  useEffect(() => {
    if (loaded) void hideAsync();
  }, [loaded]);

  useEffect(() => {
    void setBackgroundColorAsync(colors.canvas);
  }, [colors.canvas]);

  useEffect(() => {
    void reconcileAlarms();
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") void reconcileAlarms();
    });
    return () => subscription.remove();
  }, []);

  if (!loaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.canvas }}>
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
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen
            name="alarm"
            options={{
              presentation: "modal",
              contentStyle: { backgroundColor: colors.canvas },
            }}
          />
          <Stack.Screen
            name="settings"
            options={{
              presentation: "formSheet",
              sheetAllowedDetents: [0.7, 1],
              sheetGrabberVisible: true,
              sheetCornerRadius: 16,
              headerShown: false,
              contentStyle: { backgroundColor: colors.canvas },
            }}
          />
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
