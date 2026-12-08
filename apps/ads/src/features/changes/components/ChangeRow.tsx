import type { ChangeData } from "~/platform/router-types";
import { changeText } from "~/features/changes/change-text";
import { ChangeMeta } from "~/features/changes/components/ChangeMeta";
import { ChangeTarget } from "~/features/changes/components/ChangeTarget";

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
            <ChangeTarget change={change} className="font-medium" />
            <span className="text-fg-subtle"> · </span>
          </>
        ) : null}
        {changeText(change.before, change.after, currency)}
      </p>
      {change.reason ? (
        <details className="text-sm">
          <summary className="text-fg-subtle hover:text-fg-muted w-fit cursor-pointer">
            Why
          </summary>
          <p className="text-fg-muted mt-1">{change.reason}</p>
        </details>
      ) : null}
      {change.error ? (
        <p className="text-danger text-sm">{change.error}</p>
      ) : null}
      <ChangeMeta change={change} />
    </li>
  );
}
