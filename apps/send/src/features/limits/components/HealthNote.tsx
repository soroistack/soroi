import type { sendingHealth } from "~/features/limits/server/pause";
import { PausedDomain } from "~/features/limits/components/PausedDomain";

type Health = Awaited<ReturnType<typeof sendingHealth>>;

function share(part: number, whole: number) {
  return `${((100 * part) / whole).toFixed(1)}%`;
}

export function HealthNote({ health }: { health: Health }) {
  return (
    <>
      {health.paused.map((item) => (
        <PausedDomain key={item.domain} {...item} />
      ))}
      {health.sent ? (
        <p className="text-fg-muted text-sm">
          Last 30 days: {health.sent} e-mails sent,{" "}
          {share(health.bounced, health.sent)} bounced,{" "}
          {share(health.complained, health.sent)} reported as spam.
        </p>
      ) : null}
    </>
  );
}
