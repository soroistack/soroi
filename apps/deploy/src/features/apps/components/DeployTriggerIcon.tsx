import type { DeploymentTrigger } from "~/features/apps/apps";
import {
  ArrowRightLeft,
  GitCommitHorizontal,
  MousePointerClick,
  RotateCw,
  ShieldCheck,
  Undo2,
  Workflow,
} from "lucide-react";
import { TRIGGER_LABELS } from "~/features/apps/components/app-status";
import { cn } from "~/ui/class-names";

const ICONS = {
  push: GitCommitHorizontal,
  manual: MousePointerClick,
  ci: Workflow,
  rollback: Undo2,
  restart: RotateCw,
  move: ArrowRightLeft,
  patch: ShieldCheck,
} as const;

export function DeployTriggerIcon({
  trigger,
  className,
}: {
  trigger: DeploymentTrigger;
  className?: string;
}) {
  const Icon = ICONS[trigger];
  return (
    <span title={TRIGGER_LABELS[trigger]} className="inline-flex">
      <Icon
        aria-hidden
        className={cn("text-fg-subtle size-4 shrink-0", className)}
      />
      <span className="sr-only">{TRIGGER_LABELS[trigger]}</span>
    </span>
  );
}
