import type { ReactNode } from "react";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";

interface ManagersOnlyProps {
  children: ReactNode;
  // What a member reads instead. Without it they see nothing.
  note?: string;
}

export function ManagersOnly({ children, note }: ManagersOnlyProps) {
  if (useCanManage()) return children;
  return note ? <p className="text-fg-muted text-sm">{note}</p> : null;
}
