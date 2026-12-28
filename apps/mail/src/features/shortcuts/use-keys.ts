import type { Handlers } from "~/features/shortcuts/bindings";
import { useEffect, useRef } from "react";
import { addLayer } from "~/features/shortcuts/bindings";

/** Binds keys while the component is on the page. The command list offers the same actions. */
export function useKeys(handlers: Handlers) {
  const latest = useRef(handlers);
  latest.current = handlers;
  useEffect(() => addLayer(latest), []);
}
