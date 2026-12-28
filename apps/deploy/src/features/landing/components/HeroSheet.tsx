import type { HeroScene } from "~/features/landing/hero-script";
import { Server } from "lucide-react";
import { DeployCommit } from "~/features/apps/components/DeployCommit";
import { DeployLogLine } from "~/features/apps/components/DeployLogLine";
import { DeploymentBadge } from "~/features/apps/components/DeploymentBadge";
import { DeploySurface } from "~/features/landing/components/DeploySurface";
import { cheese } from "~/features/landing/demo-deploys";
import { heroLines } from "~/features/landing/hero-script";

// The app in Soroi Deploy while the push runs: its commit, its status and its log.
export function HeroSheet({ scene }: { scene: HeroScene }) {
  return (
    <div className="relative z-1 min-w-0">
      <span
        data-sheet="hub"
        className="absolute inset-y-0 right-0 left-0 xl:-right-12"
      />
      <DeploySurface className="flex h-full flex-col gap-4 p-4 sm:p-6">
        <div className="flex h-7 items-center justify-between gap-3">
          <span className="font-display text-lg font-medium tracking-tight">
            pood
          </span>
          {scene.status ? (
            <span className="flex items-center gap-3">
              <span className="text-fg-muted font-mono text-sm">
                #{cheese.number}
              </span>
              <DeploymentBadge status={scene.status} />
            </span>
          ) : (
            <span className="text-fg-muted inline-flex items-center gap-1.5 text-sm">
              <Server aria-hidden className="size-3.5" />
              vosu-1
            </span>
          )}
        </div>
        <div className="relative flex h-12 items-start">
          <div
            data-link="version"
            data-out={scene.status ? true : undefined}
            className="deploy-commit"
          >
            <DeployCommit
              deployment={cheese}
              provider={null}
              repo={null}
              meta="Friday 16:52"
            />
          </div>
          {scene.status ? null : (
            <p className="text-fg-subtle absolute inset-0 text-sm">
              Waits for a push to{" "}
              <span className="text-fg-muted font-mono">main</span>
            </p>
          )}
        </div>
        <div className="deploy-log bg-canvas rounded-control font-mono text-xs leading-5">
          <ol className="mb-auto py-2.5">
            {heroLines.slice(0, scene.lines).map((line) => (
              <DeployLogLine key={line.text} line={line} />
            ))}
          </ol>
        </div>
      </DeploySurface>
    </div>
  );
}
