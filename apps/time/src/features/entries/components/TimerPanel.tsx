import { useSuspenseQuery } from "@tanstack/react-query";
import { TimerBar } from "~/features/entries/components/TimerBar";
import { useTRPC } from "~/platform/trpc-client";

export function TimerPanel() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.entries.timer.queryOptions());
  // A new key gives the bar fresh fields when a timer starts or stops anywhere else.
  return (
    <TimerBar
      key={data.running?.id ?? "idle"}
      running={data.running}
      recent={data.recent}
    />
  );
}
