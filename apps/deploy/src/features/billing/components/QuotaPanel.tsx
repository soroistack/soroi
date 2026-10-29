import { useSuspenseQuery } from "@tanstack/react-query";
import { QUOTA_COUNTERS, QUOTA_LABELS } from "~/features/billing/billing";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Card } from "~/ui/Card";
import { ProgressBar } from "~/ui/ProgressBar";

export function QuotaPanel() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.billing.overview.queryOptions());
  const { limits, used, tier } = data.quotas;

  return (
    <Card
      title="Limits"
      description={
        tier === "starter"
          ? "Limits rise after your first paid invoice. Ask support if you need more sooner."
          : "Ask support if you need higher limits."
      }
    >
      <ul className="flex flex-col gap-4">
        {QUOTA_COUNTERS.map((counter) => {
          const share =
            limits[counter] > 0 ? (used[counter] / limits[counter]) * 100 : 100;
          return (
            <li key={counter} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-fg-muted">{QUOTA_LABELS[counter]}</span>
                <span className="font-mono tabular-nums">
                  {used[counter]} / {limits[counter]}
                </span>
              </div>
              <ProgressBar
                label={QUOTA_LABELS[counter]}
                value={share}
                tone={share >= 100 ? "danger" : share >= 80 ? "flare" : "ion"}
              />
            </li>
          );
        })}
        <li className="flex items-center justify-between gap-3 text-sm">
          <span className="text-fg-muted">{QUOTA_LABELS.dedicatedCpu}</span>
          {limits.dedicatedCpu ? (
            <Badge tone="ion">Allowed</Badge>
          ) : (
            <Badge>After first paid invoice</Badge>
          )}
        </li>
      </ul>
    </Card>
  );
}
