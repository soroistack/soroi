import { useRouteContext } from "@tanstack/react-router";
import { dayLabel, momentLabel } from "~/features/clock/format";

export function useMoment() {
  const { session } = useRouteContext({ from: "/_app" });
  return (date: Date) => momentLabel(date, session.timeZone);
}

export function useDay() {
  const { session } = useRouteContext({ from: "/_app" });
  return (date: Date) => dayLabel(date, session.timeZone);
}
