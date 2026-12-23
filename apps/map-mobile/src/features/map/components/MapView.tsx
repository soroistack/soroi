import type { ComponentProps, ComponentType, Ref, RefObject } from "react";
import type { WebViewHandle } from "~/features/map/use-map-bridge";
import { StyleSheet, View } from "react-native";
import { WebView as NativeWebView } from "react-native-webview";
import { embedUrl } from "~/features/api/api";
import { useColors, useIsDark } from "~/features/theme/theme";

// The package types WebView without its ref, but the component forwards one.
const RefWebView = NativeWebView as unknown as ComponentType<
  ComponentProps<typeof NativeWebView> & { ref?: Ref<WebViewHandle | null> }
>;

// The map page of the Map server, full screen. Our own server draws the map, so the app
// needs no map SDK and runs in Expo Go.
export function MapView({
  webRef,
  onMessage,
}: {
  webRef: RefObject<WebViewHandle | null>;
  onMessage: (data: string) => void;
}) {
  const dark = useIsDark();
  const colors = useColors();
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.canvas }]}>
      <RefWebView
        ref={webRef}
        source={{ uri: embedUrl(dark ? "dark" : "light") }}
        onMessage={(event) => onMessage(event.nativeEvent.data)}
        style={{ backgroundColor: colors.canvas }}
        originWhitelist={["https://*", "http://*"]}
        javaScriptEnabled
        geolocationEnabled={false}
        bounces={false}
        overScrollMode="never"
        setSupportMultipleWindows={false}
      />
    </View>
  );
}
