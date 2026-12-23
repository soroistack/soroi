import { useEffect } from "react";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { hideAsync, preventAutoHideAsync } from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { setBackgroundColorAsync } from "expo-system-ui";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { startSession, useSession } from "~/features/account/session";
import { RelayApproval } from "~/features/relay/components/RelayApproval";
import { fonts, useColors, useIsDark } from "~/features/theme/theme";
import { startVault, useVault } from "~/features/vault/vault-state";

void preventAutoHideAsync();
void startSession();

export default function RootLayout() {
  const colors = useColors();
  const dark = useIsDark();
  const session = useSession();
  const vault = useVault();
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

  useEffect(() => {
    void setBackgroundColorAsync(colors.canvas);
  }, [colors.canvas]);

  // The vault starts once the phone is signed in: from SecureStore at launch, or right after sign-in.
  useEffect(() => {
    if (signedIn) void startVault();
  }, [signedIn]);

  if (!ready) return null;

  const status = signedIn ? vault.status : "signed-out";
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
            <Stack.Protected guard={status === "signed-out"}>
              <Stack.Screen name="welcome" options={{ headerShown: false }} />
            </Stack.Protected>
            <Stack.Protected
              guard={
                status === "loading" ||
                status === "offline" ||
                status === "no-account"
              }
            >
              <Stack.Screen name="setup" options={{ headerShown: false }} />
            </Stack.Protected>
            <Stack.Protected guard={status === "needs-device"}>
              <Stack.Screen name="add-phone" options={{ headerShown: false }} />
            </Stack.Protected>
            <Stack.Protected guard={status === "locked"}>
              <Stack.Screen name="unlock" options={{ headerShown: false }} />
            </Stack.Protected>
            <Stack.Protected guard={status === "unlocked"}>
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen name="item/[id]" options={{ title: "" }} />
              <Stack.Screen
                name="history/[id]"
                options={{ title: "History" }}
              />
              <Stack.Screen name="trash" options={{ title: "Trash" }} />
              <Stack.Screen name="edit" options={sheet} />
              <Stack.Screen
                name="scan"
                options={{ ...sheet, title: "Add a device" }}
              />
              <Stack.Screen
                name="import-codes"
                options={{ ...sheet, title: "Import 2FA codes" }}
              />
              <Stack.Screen
                name="settings"
                options={{
                  title: "Settings",
                  presentation: "formSheet",
                  sheetAllowedDetents: [0.75, 1],
                  sheetGrabberVisible: true,
                  sheetCornerRadius: 16,
                  headerShown: false,
                  contentStyle: { backgroundColor: colors.canvas },
                }}
              />
            </Stack.Protected>
          </Stack>
          <RelayApproval unlocked={status === "unlocked"} />
        </KeyboardProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
