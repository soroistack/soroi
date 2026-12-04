import type { FromEmbed } from "@soroi/map-nav";

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage: (message: string) => void };
  }
}

export function postToApp(message: FromEmbed) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(message));
}
