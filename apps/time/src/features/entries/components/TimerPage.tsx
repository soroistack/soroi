import { TimerPanel } from "~/features/entries/components/TimerPanel";
import { WeekView } from "~/features/entries/components/WeekView";

export function TimerPage({ week }: { week?: string }) {
  return (
    <>
      <TimerPanel />
      <WeekView week={week} own />
    </>
  );
}
