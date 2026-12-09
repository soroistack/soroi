import type { StackOverview } from "~/features/apps/server/stack-overview";
import { useDokkrApp } from "~/features/dokkr-host/components/use-dokkr-app";
import {
  appCardState,
  stackHealth,
} from "~/features/home/components/stack-health";
import { serverLoad } from "~/features/servers/server-load";
import { SERVER_STATUS_LABELS } from "~/features/servers/servers";
import { cn } from "~/ui/class-names";
import { useFormat } from "~/features/i18n/use-t";
import { useT } from "~/features/i18n/use-t";

const TONES = {
  ok: {
    dot: "bg-ion status-ping shadow-[0_0_10px_var(--color-ion)]",
    text: "text-ion",
  },
  busy: {
    dot: "bg-flare shadow-[0_0_10px_var(--color-flare)]",
    text: "text-flare",
  },
  changing: { dot: "bg-flare status-pulse-fast", text: "text-flare" },
  down: {
    dot: "bg-danger shadow-[0_0_10px_var(--color-danger)]",
    text: "text-danger",
  },
} as const;

// Answers "is everything fine?" in one line, above the cards.
export function StackHealthLine({ stack }: { stack: StackOverview }) {
  const t = useT();
  const format = useFormat();
  const dokkr = useDokkrApp();
  const { tone, headline, detail } = stackHealth(t, format, {
    servers: stack.servers.map((server) => {
      const load = serverLoad(server.appServer, server.status);
      return {
        name: server.name,
        notRunning:
          server.status === "running"
            ? null
            : (SERVER_STATUS_LABELS[server.status] ?? server.status),
        load: load
          ? {
              cpu: load.cpu.percent,
              memory: load.memory?.percent ?? null,
              disk: load.disk?.percent ?? null,
            }
          : null,
      };
    }),
    apps: [
      ...(dokkr?.serverId
        ? [{ name: "Soroi Deploy", state: "live" as const }]
        : []),
      ...stack.apps.map((app) => ({
        name: app.name,
        state: appCardState(app),
      })),
    ],
  });
  const view = TONES[tone];
  return (
    <div role="status" className="flex items-start gap-3">
      <span
        aria-hidden
        className={cn("relative mt-2 size-2.5 shrink-0 rounded-full", view.dot)}
      />
      <p className="text-base">
        <span className={cn("font-medium", view.text)}>{headline}.</span>{" "}
        <span className="text-fg-muted">{detail}</span>
      </p>
    </div>
  );
}
