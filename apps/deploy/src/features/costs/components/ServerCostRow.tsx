import type { ServerCostView } from "~/features/costs/cost-types";
import { Link } from "@tanstack/react-router";
import { formatCents } from "~/features/billing/format-money";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";

export function ServerCostRow({ server }: { server: ServerCostView }) {
  const format = useFormat();
  const t = useT();
  return (
    <li className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Link
            to="/servers/$serverId"
            params={{ serverId: server.id }}
            className="text-fg hover:text-ion truncate font-medium"
          >
            {server.name}
          </Link>
          <span className="text-fg-subtle font-mono text-xs">
            {server.serverType.toUpperCase()} · {server.city} ({server.location}
            )
          </span>
        </div>
        <span className="text-fg shrink-0 font-mono tabular-nums">
          {format.money(server.monthlyCents)}
        </span>
      </div>
      <dl className="flex flex-col gap-1 text-sm">
        {server.parts.map((part) => (
          <div
            key={`${part.kind}:${part.label}`}
            className="flex justify-between gap-4"
          >
            <dt className="text-fg-muted min-w-0 truncate">{part.label}</dt>
            <dd className="text-fg-muted shrink-0 font-mono tabular-nums">
              {format.money(part.monthlyCents)}
            </dd>
          </div>
        ))}
        {server.unpricedParts > 0 ? (
          <div className="flex justify-between gap-4">
            <dt className="text-fg-subtle">
              {t("costs.serverCostRow.notInThePrice")}
            </dt>
            <dd className="text-fg-subtle shrink-0 font-mono">—</dd>
          </div>
        ) : null}
      </dl>
    </li>
  );
}
