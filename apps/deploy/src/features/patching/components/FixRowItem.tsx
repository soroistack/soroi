import type { FixRow } from "~/features/patching/patching";
import { FIX_STATE_VIEW } from "~/features/patching/components/fix-state-view";
import { PatchApplyButton } from "~/features/patching/components/PatchApplyButton";
import { formatPatchTime } from "~/features/patching/patching";
import { cn } from "~/ui/class-names";

export function FixRowItem({ row }: { row: FixRow }) {
  const view = FIX_STATE_VIEW[row.state];
  return (
    <li className="border-line flex items-start gap-3 border-b py-3 last:border-b-0">
      <span
        aria-hidden
        className={cn("mt-1.5 size-2 shrink-0 rounded-full", view.dot)}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="text-fg font-medium">{row.subject.label}</span>
          <span className={view.text}>{view.label}</span>
          {row.at ? (
            <span className="text-fg-subtle font-mono text-xs tabular-nums">
              {formatPatchTime(row.at)}
            </span>
          ) : null}
        </span>
        <span className="text-fg-muted text-sm leading-relaxed">
          {row.text}
        </span>
      </span>
      {row.action ? <PatchApplyButton action={row.action} /> : null}
    </li>
  );
}
