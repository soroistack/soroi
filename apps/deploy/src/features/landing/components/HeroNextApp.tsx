import type { HeroScene } from "~/features/landing/hero-script";
import { Plus } from "lucide-react";
import { DeployCommit } from "~/features/apps/components/DeployCommit";
import { DeploymentBadge } from "~/features/apps/components/DeploymentBadge";
import { sauna } from "~/features/landing/demo-deploys";
import { Button } from "~/ui/Button";

export function HeroNextApp({ scene }: { scene: HeroScene }) {
  return (
    <div className="bg-surface-solid rounded-panel shadow-menu relative z-1 min-w-0 p-4 sm:px-6">
      <div
        data-out={scene.next ? true : undefined}
        className="deploy-next flex flex-col gap-2"
      >
        <div className="flex h-7 items-center justify-between gap-3">
          <span className="font-display text-lg font-medium tracking-tight">
            saun
          </span>
          <span className="flex items-center gap-3">
            <span className="text-fg-muted font-mono text-sm">
              #{sauna.number}
            </span>
            <DeploymentBadge status={scene.next ?? "queued"} />
          </span>
        </div>
        <div data-link="sauna" className="deploy-commit">
          <DeployCommit
            deployment={sauna}
            provider={null}
            repo={null}
            meta="Friday 17:10"
          />
        </div>
      </div>
      {scene.next ? null : (
        <div className="absolute inset-0 flex items-center px-4 sm:px-6">
          <Button className={scene.pressed ? "scale-90" : undefined}>
            <Plus />
            New app
          </Button>
        </div>
      )}
    </div>
  );
}
