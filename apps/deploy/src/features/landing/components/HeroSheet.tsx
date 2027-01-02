import type { HeroScene } from "~/features/landing/hero-script";
import { DeployCommit } from "~/features/apps/components/DeployCommit";
import { DeployLogLine } from "~/features/apps/components/DeployLogLine";
import { DeploymentBadge } from "~/features/apps/components/DeploymentBadge";
import { DeploySurface } from "~/features/landing/components/DeploySurface";
import { cheese, saturdays } from "~/features/landing/demo-deploys";
import { heroLines } from "~/features/landing/hero-script";
import { StatusDot } from "~/ui/StatusDot";

export function HeroSheet({ scene }: { scene: HeroScene }) {
  const deploy = scene.push ? cheese : saturdays;
  const lines = heroLines(deploy);
  return (
    <DeploySurface className="z-1 flex min-w-0 flex-1 flex-col gap-3 p-4 sm:p-6">
      <div className="flex h-7 items-center justify-between gap-3">
        <span className="font-display text-lg font-medium tracking-tight">
          pood
        </span>
        <span className="flex items-center gap-3">
          <span className="text-fg-muted font-mono text-sm">
            #{deploy.number}
          </span>
          <DeploymentBadge status={scene.push ?? "live"} />
        </span>
      </div>
      <div data-sheet="hub" data-link="shop" className="deploy-commit">
        <div
          key={deploy.id}
          data-new={scene.push ? true : undefined}
          className="deploy-land"
        >
          <DeployCommit
            deployment={deploy}
            provider={null}
            repo={null}
            meta={scene.push ? "Friday 16:52" : "Wednesday 12:52"}
          />
        </div>
      </div>
      <div className="deploy-log bg-canvas rounded-control font-mono text-xs leading-5">
        <ol className="mb-auto py-2.5">
          {lines
            .slice(0, scene.push ? scene.lines : lines.length)
            .map((line) => (
              <DeployLogLine key={line.text} line={line} />
            ))}
        </ol>
      </div>
      <p className="text-fg-subtle flex h-5 items-center gap-2 text-sm">
        <span className="font-mono">#{saturdays.number}</span>
        <StatusDot
          status={scene.switched ? "off" : "running"}
          label={scene.switched ? "Kept for a rollback" : "Serves visitors"}
        />
      </p>
    </DeploySurface>
  );
}
