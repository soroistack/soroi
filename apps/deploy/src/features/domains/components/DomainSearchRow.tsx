import type { SearchResult } from "~/features/domains/domain-types";
import { formatCents } from "~/features/billing/format-money";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";

const STATUS_TEXT: Record<SearchResult["status"], string> = {
  available: "Available",
  taken: "Taken",
  premium: "Premium, not available",
  unknown: "Registry did not answer",
  invalid: "Cannot be registered",
  not_sold: "Not sold in Orbit",
  in_orbit: "Already in Orbit",
};

export function DomainSearchRow({
  result,
  onBuy,
}: {
  result: SearchResult;
  onBuy: (result: SearchResult) => void;
}) {
  const available = result.status === "available";
  return (
    <li className="border-line flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b py-3 last:border-b-0">
      <span
        className={
          available
            ? "text-fg font-mono text-[0.9375rem]"
            : "text-fg-subtle font-mono text-[0.9375rem]"
        }
      >
        {result.domain}
      </span>
      {available ? (
        <span className="flex items-center gap-4">
          <span className="flex flex-col items-end leading-tight">
            <span className="text-fg font-mono text-sm tabular-nums">
              {formatCents(result.priceCents ?? 0)} first year
            </span>
            <span className="text-fg-subtle font-mono text-xs tabular-nums">
              renews at {formatCents(result.renewalCents ?? 0)}/yr
            </span>
          </span>
          <Button size="sm" variant="primary" onClick={() => onBuy(result)}>
            Buy
          </Button>
        </span>
      ) : (
        <Badge tone={result.status === "premium" ? "flare" : "neutral"}>
          {STATUS_TEXT[result.status]}
        </Badge>
      )}
    </li>
  );
}
