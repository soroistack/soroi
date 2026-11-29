import type { ReactNode } from "react";
import { useId } from "react";

interface NavGroupProps {
  label: string;
  children: ReactNode;
}

export function NavGroup({ label, children }: NavGroupProps) {
  const id = useId();
  return (
    <div
      role="group"
      aria-labelledby={id}
      className="mt-4 flex flex-col gap-0.5 first:mt-0"
    >
      <div
        id={id}
        className="text-sidebar-muted px-2.5 pb-1.5 text-xs font-medium tracking-wide uppercase"
      >
        {label}
      </div>
      {children}
    </div>
  );
}
