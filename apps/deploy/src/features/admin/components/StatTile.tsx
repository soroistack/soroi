import type { ReactNode } from "react";
import { GlassPanel } from "~/ui/GlassPanel";

interface StatTileProps {
  label: string;
  value: ReactNode;
  // A short line under the value, e.g. "+4 in 7 days".
  hint?: ReactNode;
  brackets?: boolean;
}

export function StatTile({ label, value, hint, brackets }: StatTileProps) {
  return (
    <GlassPanel brackets={brackets} className="flex flex-col gap-2 p-5">
      <dt className="text-fg-muted text-sm">{label}</dt>
      <dd className="font-display text-[1.625rem] leading-none font-medium tracking-tight tabular-nums">
        {value}
      </dd>
      {hint ? (
        <dd className="text-fg-subtle font-mono text-xs tabular-nums">
          {hint}
        </dd>
      ) : null}
    </GlassPanel>
  );
}
