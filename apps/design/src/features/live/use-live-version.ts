import { useEffect, useRef } from "react";

// Calls `onVersion` whenever the prototype changes on the server, also by an agent over MCP.
export function useLiveVersion(
  prototypeId: string,
  share: string | null,
  onVersion: (version: number) => void,
) {
  const callback = useRef(onVersion);
  callback.current = onVersion;
  useEffect(() => {
    const query = share ? `?share=${encodeURIComponent(share)}` : "";
    const source = new EventSource(`/api/live/${prototypeId}${query}`);
    source.addEventListener("version", (event) => {
      const version = Number((event as MessageEvent<string>).data);
      if (Number.isFinite(version)) callback.current(version);
    });
    return () => source.close();
  }, [prototypeId, share]);
}
