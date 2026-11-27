import type { StackOverview } from "~/features/apps/server/stack-overview";
import type { ResourceStatus } from "~/ui/resource-status";
import { Link } from "@tanstack/react-router";
import { ExternalLink, Rocket, ScrollText } from "lucide-react";
import {
  appStateView,
  DEPLOYMENT_STATUS_VIEW,
  DOMAIN_STATUS_VIEW,
} from "~/features/apps/components/app-status";
import { timeAgo } from "~/features/databases/database-status";
import { moonState } from "~/features/home/components/stack-input";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { cn } from "~/ui/class-names";
import { StatusDot } from "~/ui/StatusDot";

const STATE_DOTS: Record<ReturnType<typeof moonState>, ResourceStatus> = {
  live: "running",
  deploying: "starting",
  failed: "error",
  idle: "off",
};

const ACTION = "max-lg:h-11";

interface FocusAppRowProps {
  app: StackOverview["apps"][number];
  now: Date;
  highlighted: boolean;
  deploying: boolean;
  onDeploy: () => void;
}

// One app in the detail card: status, addresses, last deploy and the three quick actions.
export function FocusAppRow({
  app,
  now,
  highlighted,
  deploying,
  onDeploy,
}: FocusAppRowProps) {
  const live = app.domains.find((domain) => domain.status === "active");
  const last = app.lastDeployment;
  return (
    <li
      aria-current={highlighted ? "true" : undefined}
      className={cn(
        "rounded-control border-line flex flex-col gap-2.5 border p-3",
        highlighted && "border-ion/45 bg-ion/5",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/apps/$appId"
          params={{ appId: app.id }}
          className="text-fg truncate text-base font-medium underline-offset-4 hover:underline"
        >
          {app.name}
        </Link>
        <StatusDot
          status={STATE_DOTS[moonState(app)]}
          label={
            app.status === "live" && app.lastDeployment?.status === "failed"
              ? "Last deploy failed"
              : appStateView(app).label
          }
          className="shrink-0"
        />
      </div>
      {app.domains.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {app.domains.map((domain) =>
            domain.status === "active" ? (
              <li key={domain.domain}>
                <a
                  href={`https://${domain.domain}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-fg-muted hover:text-fg inline-flex max-w-full items-center gap-1.5 font-mono text-[0.8125rem] break-all"
                >
                  {domain.domain}
                  <ExternalLink aria-hidden className="size-3.5 shrink-0" />
                </a>
              </li>
            ) : (
              <li
                key={domain.domain}
                className="text-fg-subtle font-mono text-[0.8125rem] break-all"
              >
                {domain.domain}
                <span className="font-sans">
                  {" "}
                  · {DOMAIN_STATUS_VIEW[domain.status].label}
                </span>
              </li>
            ),
          )}
        </ul>
      ) : (
        <p className="text-fg-subtle text-[0.8125rem]">No domain yet</p>
      )}
      <p className="text-fg-muted text-[0.8125rem]">
        {last ? (
          <>
            Deploy{" "}
            <span className="text-fg font-mono tabular-nums">
              #{last.number}
            </span>{" "}
            · {DEPLOYMENT_STATUS_VIEW[last.status].label} ·{" "}
            {timeAgo(last.createdAt, now)}
          </>
        ) : (
          "Not deployed yet"
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {live ? (
          <a
            href={`https://${live.domain}`}
            target="_blank"
            rel="noreferrer"
            className={cn(
              buttonVariants({ variant: "secondary", size: "sm" }),
              ACTION,
            )}
          >
            <ExternalLink />
            Open
          </a>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            disabled
            title="The app has no active domain yet"
            className={ACTION}
          >
            <ExternalLink />
            Open
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          loading={deploying}
          disabled={app.sourceMode !== "git"}
          title={
            app.sourceMode === "git"
              ? `Deploy the newest commit on ${app.branch ?? "the branch"}`
              : "Image apps deploy from CI"
          }
          onClick={onDeploy}
          className={ACTION}
        >
          <Rocket />
          Deploy
        </Button>
        <Link
          to="/apps/$appId"
          params={{ appId: app.id }}
          search={last ? { deployment: last.id } : { tab: "deploys" }}
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            ACTION,
          )}
        >
          <ScrollText />
          Logs
        </Link>
      </div>
    </li>
  );
}
