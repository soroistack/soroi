import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { cn } from "~/ui/class-names";

export function SiteWindow({
  domain,
  className,
  children,
}: {
  domain: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "site-window rounded-panel shadow-menu flex min-w-0 flex-1 flex-col overflow-hidden",
        className,
      )}
    >
      <div className="px-3 py-2.5">
        <div className="site-page rounded-control flex h-9 items-center gap-2.5 px-3.5 font-mono text-sm">
          <Lock aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">{domain}</span>
        </div>
      </div>
      <div className="site-page flex-1">{children}</div>
    </div>
  );
}
