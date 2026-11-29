import type { ReactNode } from "react";

interface SplitLayoutProps {
  // Main column: forms and long content.
  children: ReactNode;
  // Side column: summary, activity. It moves below the main column on small screens.
  aside: ReactNode;
}

export function SplitLayout({ children, aside }: SplitLayoutProps) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21.25rem]">
      <div className="flex min-w-0 flex-col gap-5">{children}</div>
      <div className="flex min-w-0 flex-col gap-5">{aside}</div>
    </div>
  );
}
