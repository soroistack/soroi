import { useSyncExternalStore } from "react";
import { useAdmin } from "./admin-context";

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

// Without isActive from the provider, an href is active on its own path and its sub-paths.
// The server snapshot is empty, so SSR and hydration render the same markup.
export function useIsActive(href: string | undefined, explicit?: boolean) {
  const { isActive } = useAdmin();
  const pathname = useSyncExternalStore(
    subscribe,
    () => window.location.pathname,
    () => "",
  );
  if (explicit !== undefined) return explicit;
  if (!href) return false;
  if (isActive) return isActive(href);
  return href === "/"
    ? pathname === "/"
    : pathname === href || pathname.startsWith(`${href}/`);
}
