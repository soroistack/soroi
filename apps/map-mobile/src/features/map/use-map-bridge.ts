import type { FromEmbed, ToEmbed } from "@soroi/map-nav";
import { useCallback, useRef, useState } from "react";

// The part of the WebView instance the bridge uses. The package types the component without a ref.
export type WebViewHandle = { injectJavaScript: (script: string) => void };

// Talks to the map page in the WebView. Messages sent before the page is ready wait in a queue.
export function useMapBridge(onEvent: (event: FromEmbed) => void) {
  const webRef = useRef<WebViewHandle>(null);
  const queue = useRef<ToEmbed[]>([]);
  const [ready, setReady] = useState(false);

  const deliver = useCallback((message: ToEmbed) => {
    const data = JSON.stringify(JSON.stringify(message));
    webRef.current?.injectJavaScript(
      `window.dispatchEvent(new MessageEvent("message", { data: ${data} })); true;`,
    );
  }, []);

  const send = useCallback(
    (message: ToEmbed) => {
      if (ready) deliver(message);
      else queue.current.push(message);
    },
    [ready, deliver],
  );

  const onMessage = useCallback(
    (raw: string) => {
      let event: FromEmbed;
      try {
        event = JSON.parse(raw) as FromEmbed;
      } catch {
        return;
      }
      if (event.type === "ready") {
        setReady(true);
        for (const message of queue.current.splice(0)) deliver(message);
      }
      onEvent(event);
    },
    [deliver, onEvent],
  );

  return { webRef, send, onMessage, ready };
}
