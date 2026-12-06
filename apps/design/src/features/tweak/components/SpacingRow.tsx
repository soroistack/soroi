import type { Side } from "~/features/tweak/tweak-dom";
import type { Tweak } from "~/features/tweak/use-tweak";
import { NumberField } from "~/features/tweak/components/NumberField";
import { SIDES } from "~/features/tweak/tweak-dom";

export function SpacingRow({
  tweak,
  kind,
  values,
}: {
  tweak: Tweak;
  kind: "padding" | "margin";
  values: Record<Side, number>;
}) {
  return (
    <div className="grid grid-cols-4 gap-1">
      {SIDES.map((side) => (
        <NumberField
          key={side}
          short={side.slice(0, 1).toUpperCase()}
          label={`${kind} ${side}`.replace(/^./, (c) => c.toUpperCase())}
          value={values[side]}
          onCommit={(value) =>
            tweak.style({ [`${kind}-${side}`]: `${value}px` }, `Change ${kind}`)
          }
        />
      ))}
    </div>
  );
}
