import type { ChangeData } from "~/platform/router-types";
import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";

// A link to the changed campaign. A boost has no campaign before it runs, so it links to its post.
export function ChangeTarget({
  change,
  className,
}: {
  change: ChangeData;
  className?: string;
}) {
  if (change.kind === "boost" && change.status !== "applied") {
    return (
      <Link
        to="/accounts"
        hash={`post-${change.campaignId}`}
        className={cn("hover:text-accent", className)}
      >
        {change.campaignName}
      </Link>
    );
  }
  return (
    <Link
      to="/c/$accountId/$campaignId"
      params={{ accountId: change.accountId, campaignId: change.campaignId }}
      className={cn("hover:text-accent", className)}
    >
      {change.campaignName}
    </Link>
  );
}
