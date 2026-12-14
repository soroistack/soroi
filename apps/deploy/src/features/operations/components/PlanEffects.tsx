import type { Plan } from "~/features/operations/operations";
import { formatCents } from "~/features/billing/format-money";

// What a plan does. A bundle shows its effects grouped by step, in run order.
export function PlanEffects({
  plan,
}: {
  plan: Pick<Plan, "effects" | "steps">;
}) {
  if (!plan.steps) {
    return (
      <ul className="text-fg flex list-disc flex-col gap-1.5 pl-5 text-sm">
        {plan.effects.map((effect) => (
          <li key={effect}>{effect}</li>
        ))}
      </ul>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-3">
        {plan.steps.map((step) => (
          <li key={step.position} className="flex gap-3">
            <span className="border-line-strong text-fg-muted grid size-6 shrink-0 place-items-center rounded-full border font-mono text-[0.6875rem]">
              {step.position + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-fg text-sm font-medium">
                  {step.summary}
                </span>
                <span className="text-fg-muted font-mono text-xs tabular-nums">
                  {step.cost.billedSeparately
                    ? "Billed separately"
                    : !step.paid
                      ? "Free"
                      : step.cost.oneOffCents
                        ? `${formatCents(step.cost.oneOffCents)} now${step.cost.monthlyCents > 0 ? ` + ${formatCents(step.cost.monthlyCents)}/mo` : ""}`
                        : `${formatCents(step.cost.monthlyCents)}/mo`}
                </span>
              </div>
              <ul className="text-fg-muted flex list-disc flex-col gap-1 pl-4 text-[0.8125rem]">
                {step.effects.map((effect) => (
                  <li key={effect}>{effect}</li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>
      <details className="group text-[0.8125rem]">
        <summary className="text-fg-subtle hover:text-fg-muted cursor-pointer">
          Read more
        </summary>
        <p className="text-fg-muted mt-1">
          Steps run in this order. If one fails, Soroi Deploy stops there and
          keeps what the earlier steps made. Nothing is undone automatically.
        </p>
      </details>
    </div>
  );
}
