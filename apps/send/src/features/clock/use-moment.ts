import { useRouteContext } from "@tanstack/react-router";
import { momentLabel } from "~/features/clock/format";

export function useMoment() {
  const { session } = useRouteContext({ from: "/_app" });
  return (date: Date) => momentLabel(date, session.timeZone);
}
