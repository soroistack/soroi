import type { Fill } from "~/features/workbooks/format";
import { useRef, useState } from "react";
import { cn } from "@soroi/ui";
import { Check, PaintBucket } from "lucide-react";
import { ToolButton } from "~/features/grid/components/ToolButton";
import { FILL_CLASSES } from "~/features/grid/fill-classes";
import { FILLS } from "~/features/workbooks/format";

export function FillPicker({
  value,
  onPick,
}: {
  value: Fill | null;
  onPick: (fill: Fill | null) => void;
}) {
  // The toolbar scrolls sideways and would clip the menu, so the menu sits fixed under the button.
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const pick = (fill: Fill | null) => {
    setAt(null);
    onPick(fill);
  };
  function toggle() {
    const box = anchor.current?.getBoundingClientRect();
    setAt(at || !box ? null : { left: box.left, top: box.bottom + 4 });
  }
  return (
    <div ref={anchor} className="shrink-0">
      <ToolButton
        label="Fill colour"
        active={at !== null || value !== null}
        onClick={toggle}
      >
        <PaintBucket />
      </ToolButton>
      {at ? (
        <>
          <div
            className="fixed inset-0 z-40"
            onMouseDown={(event) => {
              event.preventDefault();
              setAt(null);
            }}
          />
          <div
            style={at}
            className="bg-surface shadow-menu rounded-control fixed z-50 flex flex-col gap-2 p-2"
          >
            <div className="grid grid-cols-6 gap-1">
              {FILLS.map((fill) => (
                <button
                  key={fill}
                  type="button"
                  title={fill}
                  aria-label={`Fill ${fill}`}
                  aria-pressed={value === fill}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => pick(fill)}
                  className={cn(
                    "rounded-chip text-fg flex size-7 cursor-pointer items-center justify-center",
                    FILL_CLASSES[fill],
                  )}
                >
                  {value === fill ? <Check className="size-4" /> : null}
                </button>
              ))}
            </div>
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(null)}
              className="rounded-chip text-fg-muted hover:bg-raised hover:text-fg cursor-pointer px-2 py-1 text-left text-sm"
            >
              No fill
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
