import type { Plan } from "~/features/operations/operations";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { PlanCostTable } from "~/features/operations/components/PlanCostTable";
import { PlanEffects } from "~/features/operations/components/PlanEffects";
import { Button } from "~/ui/Button";

interface LaunchReviewProps {
  plan: Plan;
  onBack: () => void;
  onLaunch: () => void;
}

// The exact plan with every step, cost line and the total. One approval runs all of it.
export function LaunchReview({ plan, onBack, onLaunch }: LaunchReviewProps) {
  const format = useFormat();
  const t = useT();
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-fg text-lg font-medium tracking-tight">
          {plan.summary}
        </h2>
        <p className="text-fg-muted text-sm">
          {t("projects.launchReview.thisHappensInThis")}
        </p>
      </div>
      <PlanEffects plan={plan} />
      <PlanCostTable cost={plan.cost} />
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button variant="ghost" onClick={onBack}>
          {t("projects.launchReview.back")}
        </Button>
        <Button variant="primary" size="lg" onClick={onLaunch}>
          {t("projects.launchReview.launchFor", {
            price: plan.cost.oneOffCents
              ? t("projects.launchReview.nowPlusMonthly", {
                  once: format.money(plan.cost.oneOffCents),
                  monthly: format.money(plan.cost.monthlyCents),
                })
              : t("common.perMonth", {
                  price: format.money(plan.cost.monthlyCents),
                }),
          })}
        </Button>
      </div>
    </div>
  );
}
