import type { CheckResult } from "~/features/monitors/states";

export type PlottedCheck = { id: number; result: CheckResult };

const LEVEL: Record<CheckResult, number> = { up: 12, slow: 50, fail: 88 };

// The checks as one line, the newest at the right end. New checks push the old ones out.
export function CheckPath({
  checks,
  slots,
}: {
  checks: PlottedCheck[];
  slots: number;
}) {
  const shown = checks.slice(-slots);
  const x = (index: number) => slots - shown.length + index + 0.5;
  return (
    <div className="mon-path">
      <svg aria-hidden viewBox={`0 0 ${slots} 100`} preserveAspectRatio="none">
        {shown.slice(1).map((check, index) => {
          const from = LEVEL[shown[index]!.result];
          const to = LEVEL[check.result];
          const left = x(index);
          return (
            <path
              key={check.id}
              data-result={check.result}
              d={`M${left} ${from}C${left + 0.5} ${from} ${left + 0.5} ${to} ${left + 1} ${to}`}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </svg>
      {shown.map((check, index) => (
        <span
          key={check.id}
          data-result={check.result}
          style={{
            left: `${(x(index) / slots) * 100}%`,
            top: `${LEVEL[check.result]}%`,
          }}
        />
      ))}
    </div>
  );
}
