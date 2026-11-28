import type { JobState, PipelineState } from "~/features/pipelines/pipelines";
import type { BadgeTone } from "~/ui/Badge";
import { Badge } from "~/ui/Badge";
import { Icon } from "~/ui/Icon";

const looks: Record<
  JobState | PipelineState,
  { tone: BadgeTone; label: string }
> = {
  created: { tone: "neutral", label: "Waiting" },
  pending: { tone: "neutral", label: "Pending" },
  running: { tone: "accent", label: "Running" },
  success: { tone: "ion", label: "Passed" },
  failed: { tone: "danger", label: "Failed" },
  canceled: { tone: "neutral", label: "Canceled" },
  skipped: { tone: "neutral", label: "Skipped" },
};

export function StateBadge({ state }: { state: JobState | PipelineState }) {
  const look = looks[state];
  return (
    <Badge tone={look.tone}>
      {state === "running" && (
        <span className="animate-breathe bg-accent size-1.5 rounded-full" />
      )}
      {state === "success" && <Icon name="check" className="size-3.5" />}
      {state === "failed" && <Icon name="cross" className="size-3.5" />}
      {look.label}
    </Badge>
  );
}
