import { useSyncExternalStore } from "react";
import { useT } from "~/features/i18n/use-t";

function subscribe(onTick: () => void) {
  const timer = setInterval(onTick, 1000);
  return () => clearInterval(timer);
}

function getTime() {
  return new Date().toISOString().slice(11, 19);
}

// The server renders dashes. The client fills in the time after hydration.
export function UtcClock() {
  const t = useT();
  const time = useSyncExternalStore(subscribe, getTime, () => "--:--:--");

  return (
    <span className="text-fg-subtle hidden items-center gap-1.5 font-mono text-xs tabular-nums md:inline-flex">
      <time suppressHydrationWarning>{time}</time>
      <span>{t("shell.utcClock.utc")}</span>
    </span>
  );
}
