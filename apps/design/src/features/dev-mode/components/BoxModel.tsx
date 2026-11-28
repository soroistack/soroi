import type { boxSpec } from "~/features/dev-mode/specs";

type Box = ReturnType<typeof boxSpec>;

function Value({ value }: { value: number }) {
  return (
    <span className={value === 0 ? "text-fg-subtle" : "text-fg"}>
      {Math.round(value * 100) / 100}
    </span>
  );
}

// Like the browser devtools box: padding around the content, with the size in the middle.
export function BoxModel({ box }: { box: Box }) {
  const padding = box.padding ?? [0, 0, 0, 0];
  return (
    <div className="px-2 py-1">
      <div
        className="border-accent/40 text-2xs relative grid grid-cols-[2rem_1fr_2rem] grid-rows-[1.5rem_auto_1.5rem] rounded-lg border border-dashed font-mono"
        style={{
          background:
            "repeating-linear-gradient(45deg, color-mix(in oklch, var(--accent) 9%, transparent) 0 2px, transparent 2px 6px)",
        }}
      >
        <span className="text-accent text-2xs absolute top-1 left-1.5">
          padding
        </span>
        <span className="col-start-2 row-start-1 grid place-items-center">
          <Value value={padding[0]} />
        </span>
        <span className="col-start-1 row-start-2 grid place-items-center">
          <Value value={padding[3]} />
        </span>
        <span className="bg-surface border-line-strong text-fg col-start-2 row-start-2 grid place-items-center rounded-md border px-2 py-2.5 tabular-nums">
          {Math.round(box.width)} × {Math.round(box.height)}
        </span>
        <span className="col-start-3 row-start-2 grid place-items-center">
          <Value value={padding[1]} />
        </span>
        <span className="col-start-2 row-start-3 grid place-items-center">
          <Value value={padding[2]} />
        </span>
      </div>
    </div>
  );
}
