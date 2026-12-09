import type { DeploymentTrigger, GitProvider } from "~/features/apps/apps";
import { shortSha } from "~/features/apps/apps";
import { commitUrl, firstLine } from "~/features/apps/components/app-status";
import { DeployTriggerIcon } from "~/features/apps/components/DeployTriggerIcon";
import { useT } from "~/features/i18n/use-t";
import { Badge } from "~/ui/Badge";
import { cn } from "~/ui/class-names";

interface DeployCommitProps {
  deployment: {
    trigger: DeploymentTrigger;
    commitSha: string | null;
    commitMessage: string | null;
    commitAuthor: string | null;
    sourceImage: string | null;
    rollbackOfNumber?: number | null;
  };
  provider: GitProvider | null;
  repo: string | null;
  // Extra text after the author, e.g. "3 min ago".
  meta?: string;
  className?: string;
}

// What a deploy shipped: the commit line, its short SHA as a link, and who wrote it.
export function DeployCommit({
  deployment,
  provider,
  repo,
  meta,
  className,
}: DeployCommitProps) {
  const t = useT();
  const sha = shortSha(deployment.commitSha);
  const href = commitUrl(provider, repo, deployment.commitSha);
  const title =
    firstLine(deployment.commitMessage) || (deployment.sourceImage ?? "Deploy");
  return (
    <div className={cn("flex min-w-0 items-start gap-2", className)}>
      <DeployTriggerIcon trigger={deployment.trigger} className="mt-0.5" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2">
          <span className="text-fg truncate text-sm">{title}</span>
          {deployment.trigger === "rollback" ? (
            <Badge tone="flare" className="h-5 shrink-0 px-1.5">
              {deployment.rollbackOfNumber
                ? t("apps.deployCommit.rollbackTo", {
                    number: String(deployment.rollbackOfNumber),
                  })
                : t("apps.deployCommit.rollback")}
            </Badge>
          ) : null}
        </span>
        <span className="text-fg-subtle flex flex-wrap items-center gap-x-2 text-xs">
          {sha ? (
            href ? (
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                className="hover:text-ion relative z-10 font-mono underline-offset-2 hover:underline"
              >
                {sha}
              </a>
            ) : (
              <span className="font-mono">{sha}</span>
            )
          ) : null}
          {deployment.commitAuthor ? (
            <span>{deployment.commitAuthor}</span>
          ) : null}
          {meta ? <span>{meta}</span> : null}
        </span>
      </div>
    </div>
  );
}
