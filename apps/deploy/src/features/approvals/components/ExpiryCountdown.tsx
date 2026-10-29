import { useSyncExternalStore } from "react";
import { formatCountdown, formatUtc } from "~/features/approvals/approvals";

let now = Date.now();

function subscribe(onTick: () => void) {
  now = Date.now();
  const timer = setInterval(() => {
    now = Date.now();
    onTick();
  }, 1000);
  return () => clearInterval(timer);
}

// Ticks every second on the client. The server render shows the fixed time, so hydration matches.
export function ExpiryCountdown({ expiresAt }: { expiresAt: Date }) {
  const current = useSyncExternalStore(
    subscribe,
    () => now,
    () => null,
  );

  if (current === null) {
    return <span>Expires {formatUtc(expiresAt)}</span>;
  }
  const left = expiresAt.getTime() - current;
  return left > 0 ? (
    <span>
      Expires in{" "}
      <span className="text-fg font-mono tabular-nums">
        {formatCountdown(left)}
      </span>
    </span>
  ) : (
    <span>Expired</span>
  );
}
