import type { ChangeData } from "~/platform/router-types";
import { Link } from "@tanstack/react-router";
import { changeText } from "~/features/changes/change-text";
import { ChangeMeta } from "~/features/changes/components/ChangeMeta";

export function ChangeRow({
  change,
  currency,
  showCampaign = true,
}: {
  change: ChangeData;
  currency: string;
  showCampaign?: boolean;
}) {
  return (
    <li className="flex flex-col gap-0.5 px-5 py-3">
      <p className="text-sm">
        {showCampaign ? (
          <>
            <Link
              to="/c/$accountId/$campaignId"
              params={{
                accountId: change.accountId,
                campaignId: change.campaignId,
              }}
              className="hover:text-accent font-medium"
            >
              {change.campaignName}
            </Link>
            <span className="text-fg-subtle"> · </span>
          </>
        ) : null}
        {changeText(change.before, change.after, currency)}
      </p>
      {change.reason ? (
        <p className="text-fg-muted text-sm">“{change.reason}”</p>
      ) : null}
      {change.error ? (
        <p className="text-danger text-sm">{change.error}</p>
      ) : null}
      <ChangeMeta change={change} />
    </li>
  );
}
