import { useRouteContext } from "@tanstack/react-router";

// True when the person picked the 12-hour clock in Soroi Account. The landing page has no session.
export function useHour12() {
  const { session } = useRouteContext({ from: "/_app" });
  return session?.timeFormat === "12h";
}
