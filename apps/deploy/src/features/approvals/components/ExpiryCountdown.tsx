import { useSyncExternalStore } from "react";
import { formatCountdown } from "~/features/approvals/approvals";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";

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
  const format = useFormat();
  const t = useT();
  const current = useSyncExternalStore(
    subscribe,
    () => now,
    () => null,
  );

  if (current === null) {
    return (
      <span>
        {t("approvals.expiryCountdown.expires", { utc: format.utc(expiresAt) })}
      </span>
    );
  }
  const left = expiresAt.getTime() - current;
  return left > 0 ? (
    <span>
      {t("approvals.expiryCountdown.expiresIn")}
      <span className="text-fg font-mono tabular-nums">
        {formatCountdown(left)}
      </span>
    </span>
  ) : (
    <span>{t("approvals.expiryCountdown.expired")}</span>
  );
}
