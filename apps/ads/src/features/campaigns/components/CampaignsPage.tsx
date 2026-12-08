import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { NoAccounts } from "~/features/accounts/components/NoAccounts";
import { MonthBudget } from "~/features/budget/components/MonthBudget";
import { CampaignTable } from "~/features/campaigns/components/CampaignTable";
import { RangePicker } from "~/features/campaigns/components/RangePicker";
import { WaitingChanges } from "~/features/changes/components/WaitingChanges";
import { DEFAULT_RANGE } from "~/features/clock/range-search";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/");

export function CampaignsPage() {
  const trpc = useTRPC();
  const range = route.useSearch().range ?? DEFAULT_RANGE;
  const { data } = useSuspenseQuery(
    trpc.campaigns.table.queryOptions({ range }),
  );
  if (data.accounts.length === 0) return <NoAccounts />;
  return (
    <>
      <MonthBudget />
      <WaitingChanges />
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-medium">Campaigns</h2>
          <RangePicker value={range} />
        </div>
        <CampaignTable data={data} />
      </section>
    </>
  );
}
