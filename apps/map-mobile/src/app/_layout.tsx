import { useEffect } from "react";
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
  useFonts,
} from "@expo-google-fonts/instrument-sans";
import { startReports } from "@soroi/phone-report";
import Constants from "expo-constants";
import { Stack } from "expo-router";
import { hideAsync, preventAutoHideAsync } from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { setBackgroundColorAsync } from "expo-system-ui";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useColors, useIsDark } from "~/features/theme/theme";

startReports({
  name: "map-mobile",
  key: "pk_6114364ea143201d50ff4d6a2ab8b6ca",
  release: Constants.expoConfig?.version,
  system: `${Platform.OS} ${Platform.Version}`,
});
void preventAutoHideAsync();

export { ErrorScreen as ErrorBoundary } from "~/features/feedback/components/ErrorScreen";

export default function RootLayout() {
  const colors = useColors();
  const dark = useIsDark();
  const [loaded] = useFonts({
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
  });

  useEffect(() => {
    if (loaded) void hideAsync();
  }, [loaded]);

  // The window shows behind the status bar and the system navigation bar. It follows the app theme.
  useEffect(() => {
    void setBackgroundColorAsync(colors.canvas);
  }, [colors.canvas]);

  if (!loaded) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style={dark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.canvas },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen
          name="search"
          options={{ animation: "fade_from_bottom" }}
        />
        <Stack.Screen
          name="settings"
          options={{ animation: "slide_from_right" }}
        />
      </Stack>
    </SafeAreaProvider>
  );
}
