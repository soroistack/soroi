import type { Usage } from "~/features/pipelines/pipelines";
import { panel } from "~/ui/panel";

export function UsageSummary({ usage }: { usage: Usage }) {
  const full = usage.slots > 0 && usage.slotsInUse >= usage.slots;
  const starved = usage.waitingJobs > 0 && usage.online === 0;
  return (
    <div className={`${panel} grid gap-4 p-4 sm:grid-cols-4 sm:p-5`}>
      <div className="sm:col-span-2">
        <p className="text-caption text-fg-muted">Job slots in use</p>
        <p className="font-display mt-1 text-2xl font-medium tracking-tight">
          {usage.slotsInUse}{" "}
          <span className="text-fg-subtle">of {usage.slots}</span>
          <span
            className={`ml-3 font-mono text-sm ${full ? "text-danger" : "text-fg-muted"}`}
          >
            {usage.percent}%
          </span>
        </p>
        <div
          className="bg-raised mt-3 h-2 overflow-hidden rounded-full"
          role="progressbar"
          aria-label="Job slots in use"
          aria-valuenow={usage.percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full transition-all ${full ? "bg-danger" : "bg-accent"}`}
            style={{ width: `${usage.percent}%` }}
          />
        </div>
      </div>
      <div>
        <p className="text-caption text-fg-muted">Runners online</p>
        <p className="font-display mt-1 text-2xl font-medium tracking-tight">
          {usage.online}{" "}
          <span className="text-fg-subtle">of {usage.total}</span>
        </p>
      </div>
      <div>
        <p className="text-caption text-fg-muted">Jobs waiting</p>
        <p
          className={`font-display mt-1 text-2xl font-medium tracking-tight ${starved ? "text-danger" : ""}`}
        >
          {usage.waitingJobs}
        </p>
        {starved && (
          <p className="text-caption text-danger mt-1">
            No runner is online to take them.
          </p>
        )}
      </div>
    </div>
  );
}
