import type { CampaignTableData } from "~/platform/router-types";
import { cn } from "@soroi/ui";
import { Link, useNavigate } from "@tanstack/react-router";
import { StatusLabel } from "~/features/campaigns/components/StatusLabel";
import { costPerResult } from "~/features/campaigns/cost-per-result";
import { shortDay } from "~/features/clock/short-day";
import { formatCount, formatMoney } from "~/features/money/money";
import { PlatformMark } from "~/features/platforms/components/PlatformMark";
import { platformName } from "~/features/platforms/platform";
import { resultWords } from "~/features/results/result-words";

const cell = "px-4 py-3";
const number = `${cell} text-right tabular-nums`;

export function CampaignTable({ data }: { data: CampaignTableData }) {
  const navigate = useNavigate();
  const money = (cents: number) => formatMoney(cents, data.currency);
  const words = resultWords(data.resultName);
  return (
    <div className="rounded-panel bg-surface overflow-x-auto">
      <table className="w-full min-w-2xl text-sm">
        <thead>
          <tr className="text-fg-subtle text-caption border-line border-b text-left">
            <th className={`${cell} font-medium`}>Campaign</th>
            <th className={`${cell} font-medium`}>Status</th>
            <th className={`${cell} text-right font-medium`}>Daily budget</th>
            <th className={`${cell} text-right font-medium`}>Spent</th>
            <th className={`${cell} text-right font-medium`}>{words.Many}</th>
            <th className={`${cell} text-right font-medium`}>
              Per {words.one}
            </th>
          </tr>
        </thead>
        <tbody className="divide-line divide-y">
          {data.rows.map((row) => (
            <tr
              key={`${row.accountId}:${row.id}`}
              onClick={() =>
                void navigate({
                  to: "/c/$accountId/$campaignId",
                  params: { accountId: row.accountId, campaignId: row.id },
                })
              }
              className={cn(
                "hover:bg-raised/50 cursor-pointer transition-colors",
                (row.status === "paused" || row.ended) && "text-fg-muted",
              )}
            >
              <td className={cell}>
                <span className="flex items-center gap-3">
                  <PlatformMark platform={row.platform} />
                  <span className="flex min-w-0 flex-col">
                    <Link
                      to="/c/$accountId/$campaignId"
                      params={{ accountId: row.accountId, campaignId: row.id }}
                      className="text-fg truncate font-medium"
                    >
                      {row.name}
                    </Link>
                    <span className="text-fg-subtle text-caption truncate">
                      {platformName[row.platform]} · {row.kind}
                      {row.endDay && !row.ended
                        ? ` · until ${shortDay(row.endDay)}`
                        : ""}
                    </span>
                  </span>
                </span>
              </td>
              <td className={cell}>
                <StatusLabel status={row.status} ended={row.ended} />
              </td>
              <td className={number}>{money(row.dailyBudget)}</td>
              <td className={number}>{money(row.spend)}</td>
              <td className={number}>{formatCount(row.results)}</td>
              <td className={number}>
                {costPerResult(row.spend, row.results, data.currency)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-line border-t font-medium">
            <td className={cell} colSpan={3}>
              Total
            </td>
            <td className={number}>{money(data.totals.spend)}</td>
            <td className={number}>{formatCount(data.totals.results)}</td>
            <td className={number}>
              {costPerResult(
                data.totals.spend,
                data.totals.results,
                data.currency,
              )}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
