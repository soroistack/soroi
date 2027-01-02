import type { Plan } from "~/features/operations/operations";
import { useNow } from "~/features/databases/components/use-now";

export function usePlanExpired(
  plan: Pick<Plan, "status" | "review" | "expiresAt">,
) {
  const now = useNow(1000);
  if (plan.review) return false;
  return (
    plan.status === "expired" ||
    (plan.status === "pending" && plan.expiresAt <= now)
  );
}
