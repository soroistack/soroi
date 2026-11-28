import { Panel } from "~/features/issues/components/Panel";

export function HourlyChart({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  const total = values.reduce((sum, value) => sum + value, 0);
  return (
    <Panel title="Last 3 days" aside={`${total} events`}>
      <svg
        viewBox={`0 0 ${values.length * 4} 48`}
        preserveAspectRatio="none"
        className="h-16 w-full"
        role="img"
        aria-label={`${total} events in the last 72 hours, peak ${max} in one hour`}
      >
        {values.map((value, index) => {
          const height = value === 0 ? 1 : Math.max(2, (value / max) * 48);
          return (
            <rect
              key={index}
              x={index * 4}
              y={48 - height}
              width={3}
              height={height}
              rx={0.75}
              className={value === 0 ? "fill-line-strong" : "fill-danger/70"}
            />
          );
        })}
      </svg>
      <div className="text-2xs text-fg-subtle -mt-2 flex justify-between">
        <span>72 h ago</span>
        <span>now</span>
      </div>
    </Panel>
  );
}
