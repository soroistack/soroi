import type { ReactNode } from "react";

export function LaneSheet({
  className = "",
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return <div className={`git-lane ${className}`}>{children}</div>;
}
