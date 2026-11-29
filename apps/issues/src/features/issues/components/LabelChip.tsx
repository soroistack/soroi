import type { Tone } from "~/features/workspaces/workspaces";
import { toneDot } from "~/ui/tone-classes";

export function LabelChip({ name, tone }: { name: string; tone: Tone }) {
  return (
    <span className="rounded-chip border-line-strong text-2xs text-fg-muted inline-flex h-5 max-w-32 items-center gap-1.5 border px-1.5 font-medium">
      <span
        aria-hidden
        className={`size-1.5 shrink-0 rounded-full ${toneDot[tone]}`}
      />
      <span className="truncate">{name}</span>
    </span>
  );
}
