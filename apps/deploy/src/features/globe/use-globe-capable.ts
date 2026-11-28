import { useSyncExternalStore } from "react";

const QUERIES = [
  "(min-width: 768px)",
  "(prefers-reduced-motion: no-preference)",
  "(pointer: fine)",
];

let webglSupport: boolean | null = null;

function supportsWebgl() {
  if (webglSupport === null) {
    try {
      webglSupport =
        document.createElement("canvas").getContext("webgl2") !== null;
    } catch {
      webglSupport = false;
    }
  }
  return webglSupport;
}

function subscribe(onChange: () => void) {
  const lists = QUERIES.map((query) => window.matchMedia(query));
  for (const list of lists) list.addEventListener("change", onChange);
  return () => {
    for (const list of lists) list.removeEventListener("change", onChange);
  };
}

function getSnapshot() {
  return (
    QUERIES.every((query) => window.matchMedia(query).matches) &&
    navigator.hardwareConcurrency >= 4 &&
    supportsWebgl()
  );
}

// True only on desktop browsers with WebGL, a fine pointer, 4+ cores and motion allowed.
// The server and the hydration pass get false, so they render the static map.
export function useGlobeCapable() {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
