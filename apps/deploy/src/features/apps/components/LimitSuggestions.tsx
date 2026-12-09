import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Gauge } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";

// Quiet lines on Home: apps whose limits do not fit their use, and servers near their limits.
export function LimitSuggestions() {
  const t = useT();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.apps.limitSuggestions.queryOptions());
  if (data.apps.length === 0 && data.servers.length === 0) return null;

  return (
    <section
      aria-label={t("apps.limitSuggestions.suggestions")}
      className="flex flex-col gap-1.5"
    >
      {data.servers.map((entry) => (
        <p
          key={`${entry.serverId}:${entry.kind}`}
          className="flex items-start gap-2 text-sm"
        >
          <Gauge aria-hidden className="text-flare mt-0.5 size-4 shrink-0" />
          <Link
            to="/servers/$serverId"
            params={{ serverId: entry.serverId }}
            className="text-flare underline-offset-4 hover:underline"
          >
            {entry.message}
          </Link>
        </p>
      ))}
      {data.apps.map((entry) => {
        const raise =
          entry.memory?.direction === "raise" ||
          entry.cpu?.direction === "raise";
        return (
          <p key={entry.appId} className="flex items-start gap-2 text-sm">
            <Gauge
              aria-hidden
              className={`mt-0.5 size-4 shrink-0 ${raise ? "text-flare" : "text-ion"}`}
            />
            <Link
              to="/apps/$appId"
              params={{ appId: entry.appId }}
              search={{ tab: "settings" }}
              className={`underline-offset-4 hover:underline ${raise ? "text-flare" : "text-fg-muted hover:text-fg"}`}
            >
              {entry.message}
            </Link>
          </p>
        );
      })}
    </section>
  );
}
