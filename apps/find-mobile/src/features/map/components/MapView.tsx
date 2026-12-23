import type { ComponentProps, ComponentType, Ref, RefObject } from "react";
import type { WebViewHandle } from "~/features/map/use-map-bridge";
import { StyleSheet, View } from "react-native";
import { WebView as NativeWebView } from "react-native-webview";
import { MAP_URL } from "~/features/account/account";
import { useColors, useIsDark } from "~/features/theme/theme";

// The package types WebView without its ref, but the component forwards one.
const RefWebView = NativeWebView as unknown as ComponentType<
  ComponentProps<typeof NativeWebView> & { ref?: Ref<WebViewHandle | null> }
>;

// The app keeps sending people's positions to the page in the WebView, so it must stay our page.
// Other links, like the map credits, open in the browser.
const OWN_PAGES = [MAP_URL];

// The map page of the Soroi Map server, full screen. The page draws the people, so the app
// needs no map SDK.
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
        source={{ uri: `${MAP_URL}/embed?theme=${dark ? "dark" : "light"}` }}
        onMessage={(event) => onMessage(event.nativeEvent.data)}
        style={{ backgroundColor: colors.canvas }}
        originWhitelist={OWN_PAGES}
        javaScriptEnabled
        geolocationEnabled={false}
        bounces={false}
        overScrollMode="never"
        setSupportMultipleWindows={false}
      />
    </View>
  );
}
