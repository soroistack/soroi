import type { ReactNode } from "react";
import type { OperatorPermission } from "~/features/admin/permissions";
import { useCan } from "~/features/admin/use-can";

interface CanProps {
  permission: OperatorPermission;
  children: ReactNode;
  fallback?: ReactNode;
}

export function Can({ permission, children, fallback = null }: CanProps) {
  return useCan(permission) ? children : fallback;
}
