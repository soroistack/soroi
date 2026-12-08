import { useEffect } from "react";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { hideAsync, preventAutoHideAsync } from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { setBackgroundColorAsync } from "expo-system-ui";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { startCodes, useCodes } from "~/features/codes/codes-state";
import { fonts, useColors, useIsDark } from "~/features/theme/theme";

void preventAutoHideAsync();
void startCodes();

export default function RootLayout() {
  const colors = useColors();
  const dark = useIsDark();
  const codes = useCodes();
  const base = dark ? DarkTheme : DefaultTheme;
  const [loaded] = useFonts({
    "Geist-Regular": require("../../assets/fonts/Geist-Regular.ttf"),
    "Geist-Medium": require("../../assets/fonts/Geist-Medium.ttf"),
    "Geist-SemiBold": require("../../assets/fonts/Geist-SemiBold.ttf"),
    "GeistMono-Regular": require("../../assets/fonts/GeistMono-Regular.ttf"),
    "GeistMono-Medium": require("../../assets/fonts/GeistMono-Medium.ttf"),
  });
  const ready = loaded && codes.status !== "loading";

  useEffect(() => {
    if (ready) void hideAsync();
  }, [ready]);

  useEffect(() => {
    void setBackgroundColorAsync(colors.canvas);
  }, [colors.canvas]);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ThemeProvider
        value={{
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
        }}
      >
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
            headerStyle: { backgroundColor: colors.canvas },
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen
            name="add"
            options={{
              presentation: "modal",
              title: "Add a code",
              contentStyle: { backgroundColor: colors.canvas },
            }}
          />
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
