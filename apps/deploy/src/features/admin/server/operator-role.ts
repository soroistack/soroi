import type { OperatorRole } from "~/features/admin/permissions";
import { isOperator } from "~/features/accounts/server/operators";

// Every operator in OPERATOR_EMAILS has the "operator" role. Stored roles can replace this later.
export function operatorRoleOf(user: {
  email: string;
  emailVerified: boolean;
}): OperatorRole | null {
  return isOperator(user) ? "operator" : null;
}
