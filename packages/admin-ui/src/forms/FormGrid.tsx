import type { ReactNode } from "react";
import { cn } from "../theme/class-names";

interface FormGridProps {
  columns?: 1 | 2 | 3;
  children: ReactNode;
  className?: string;
}

export function FormGrid({ columns = 2, children, className }: FormGridProps) {
  return (
    <div
      className={cn(
        "grid gap-x-4 gap-y-5",
        columns === 2 && "sm:grid-cols-2",
        columns === 3 && "sm:grid-cols-3",
        className,
      )}
    >
      {children}
    </div>
  );
}
