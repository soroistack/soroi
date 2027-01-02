import type { Plan } from "~/features/operations/operations";
import { CircleCheck, CircleX } from "lucide-react";
import { describeReview } from "~/features/approvals/approvals";
import { cn } from "~/ui/class-names";

export function PlanReviewLabel({
  plan,
  className,
}: {
  plan: Pick<Plan, "review"> & { reviewerName: string | null };
  className?: string;
}) {
  if (!plan.review) return null;
  const { label, detail } = describeReview(plan.review, plan.reviewerName);
  const Icon = plan.review.approved ? CircleCheck : CircleX;
  return (
    <span
      className={cn("inline-flex flex-wrap items-center gap-x-1.5", className)}
    >
      <span
        className={cn(
          "inline-flex items-center gap-1.5 font-medium",
          plan.review.approved ? "text-ion" : "text-fg",
        )}
      >
        <Icon aria-hidden className="size-4 shrink-0" />
        {label}
      </span>
      <span className="text-fg-muted">{detail}</span>
    </span>
  );
}
