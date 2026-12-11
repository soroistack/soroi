import { useCallback, useEffect, useRef, useState } from "react";

export interface RemoteCursor {
  session: string;
  name: string;
  hue: number;
  x: number | null;
  y: number | null;
}

type LiveEvent =
  | { type: "version"; version: number }
  | ({ type: "cursor" } & RemoteCursor)
  | { type: "leave"; session: string };

// Posts at most this often. The server drops posts that come closer together.
const SEND_EVERY_MS = 50;

// One event stream per open board: new versions (also from agents over MCP) and the other
// people's cursors. `sendCursor` takes board coordinates, or null when the pointer leaves.
export function useLiveBoard(
  prototypeId: string,
  share: string | null,
  onVersion: (version: number) => void,
) {
  const callback = useRef(onVersion);
  callback.current = onVersion;
  const [cursors, setCursors] = useState<Record<string, RemoteCursor>>({});
  const session = useRef<{ session: string; key: string } | null>(null);
  const pending = useRef<{ x: number | null; y: number | null } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSent = useRef(0);

  useEffect(() => {
    const query = share ? `?share=${encodeURIComponent(share)}` : "";
    const source = new EventSource(`/api/live/${prototypeId}${query}`);
    source.addEventListener("hello", (event) => {
      session.current = JSON.parse((event as MessageEvent<string>).data);
      setCursors({});
    });
    source.addEventListener("live", (message) => {
      const event = JSON.parse(
        (message as MessageEvent<string>).data,
      ) as LiveEvent;
      if (event.type === "version") callback.current(event.version);
      else if (event.type === "leave")
        setCursors(({ [event.session]: _gone, ...rest }) => rest);
      else {
        const { type: _type, ...cursor } = event;
        setCursors((current) => ({ ...current, [cursor.session]: cursor }));
      }
    });
    return () => {
      source.close();
      session.current = null;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [prototypeId, share]);

  const flush = useCallback(() => {
    timer.current = null;
    const point = pending.current;
    const current = session.current;
    if (!point || !current) return;
    pending.current = null;
    lastSent.current = Date.now();
    void fetch(`/api/live/${prototypeId}/cursor`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...current, ...point }),
      keepalive: true,
    }).catch(() => {});
  }, [prototypeId]);

  const sendCursor = useCallback(
    (x: number | null, y: number | null) => {
      pending.current = {
        x: x === null ? null : Math.round(x),
        y: y === null ? null : Math.round(y),
      };
      if (timer.current) return;
      const wait = Math.max(0, lastSent.current + SEND_EVERY_MS - Date.now());
      timer.current = setTimeout(flush, wait);
    },
    [flush],
  );

  return { cursors: Object.values(cursors), sendCursor };
}
