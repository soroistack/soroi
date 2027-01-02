import { buttonVariants } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, getRouteApi } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { managerName, managerUrl } from "~/features/accounts/manager-url";
import { AdsSection } from "~/features/campaigns/components/AdsSection";
import { BudgetControl } from "~/features/campaigns/components/BudgetControl";
import { SpendChart } from "~/features/campaigns/components/SpendChart";
import { StatusControl } from "~/features/campaigns/components/StatusControl";
import { StatusLabel } from "~/features/campaigns/components/StatusLabel";
import { costPerResult } from "~/features/campaigns/cost-per-result";
import { ChangeRow } from "~/features/changes/components/ChangeRow";
import { WaitingChange } from "~/features/changes/components/WaitingChange";
import { shortDay } from "~/features/clock/short-day";
import { formatCount, formatMoney } from "~/features/money/money";
import { PlatformMark } from "~/features/platforms/components/PlatformMark";
import { platformName } from "~/features/platforms/platform";
import { resultWords } from "~/features/results/result-words";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/c/$accountId/$campaignId");

export function CampaignPage() {
  const trpc = useTRPC();
  const params = route.useParams();
  const { data } = useSuspenseQuery(trpc.campaigns.detail.queryOptions(params));
  const waiting = useSuspenseQuery(
    trpc.changes.waiting.queryOptions(),
  ).data.filter(
    (change) =>
      change.accountId === data.account.id &&
      change.campaignId === data.campaign.id,
  );
  const history = data.changes.filter((change) => change.status !== "proposed");
  const { campaign, totals, currency } = data;
  const words = resultWords(data.resultName);
  const stats = [
    { label: "Spent", value: formatMoney(totals.spend, currency) },
    { label: words.Many, value: formatCount(totals.results) },
    {
      label: `Per ${words.one}`,
      value: costPerResult(totals.spend, totals.results, currency),
    },
    { label: "Clicks", value: formatCount(totals.clicks) },
  ];
  return (
    <>
      <div className="flex flex-col gap-4">
        <Link
          to="/"
          className="text-fg-subtle hover:text-fg flex w-fit items-center gap-1.5 text-sm"
        >
          <ArrowLeft className="size-4" />
          Campaigns
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <h1 className="font-display text-title font-medium tracking-tight">
              {campaign.name}
            </h1>
            <p className="text-fg-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <PlatformMark platform={data.account.platform} />
              {platformName[data.account.platform]} · {campaign.kind} ·{" "}
              {data.account.name}
              <span aria-hidden>·</span>
              <StatusLabel status={campaign.status} ended={campaign.ended} />
              {campaign.endDay ? (
                <span>
                  {shortDay(campaign.startDay)} to {shortDay(campaign.endDay)}
                </span>
              ) : null}
            </p>
          </div>
          {campaign.ended ? null : data.account.demo ? (
            <StatusControl data={data} />
          ) : (
            <a
              href={managerUrl(data.account)}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: "ghost" })}
            >
              Change it in {managerName[data.account.platform]}
              <ArrowUpRight />
            </a>
          )}
        </div>
      </div>

      {waiting.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-medium">Waiting for you</h2>
          <ul className="rounded-panel bg-surface divide-line divide-y">
            {waiting.map((change) => (
              <WaitingChange key={change.id} change={change} />
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-panel bg-surface flex flex-col gap-6 p-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <BudgetControl data={data} />
          <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4">
            {stats.map((stat) => (
              <div key={stat.label} className="flex flex-col gap-0.5">
                <dt className="text-fg-subtle text-caption">
                  {stat.label}, 30 days
                </dt>
                <dd className="text-lg tabular-nums">{stat.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <SpendChart data={data} />
      </section>

      <AdsSection data={data} />

      {history.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-medium">History</h2>
          <ul className="rounded-panel bg-surface divide-line divide-y">
            {history.map((change) => (
              <ChangeRow
                key={change.id}
                change={change}
                currency={currency}
                showCampaign={false}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
