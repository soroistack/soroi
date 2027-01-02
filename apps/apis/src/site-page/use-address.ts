import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  const onHash = () => {
    onChange();
    window.scrollTo(0, 0);
  };
  window.addEventListener("hashchange", onHash);
  return () => window.removeEventListener("hashchange", onHash);
}

export function useAddress() {
  return useSyncExternalStore(subscribe, () => location.hash || "#/");
}
