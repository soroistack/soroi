import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { CircleCheck, Info, TriangleAlert } from "lucide-react";
import { cn } from "../theme/class-names";

const tones = {
  info: { classes: "border-info/25 bg-info-soft", icon: Info, iconClass: "text-info" },
  success: { classes: "border-success/25 bg-success-soft", icon: CircleCheck, iconClass: "text-success" },
  warning: { classes: "border-warning/25 bg-warning-soft", icon: TriangleAlert, iconClass: "text-warning" },
  danger: { classes: "border-danger/25 bg-danger-soft", icon: TriangleAlert, iconClass: "text-danger" },
} as const;

interface NoticeProps {
  tone?: keyof typeof tones;
  title: ReactNode;
  children?: ReactNode;
  icon?: LucideIcon;
  // A button or link at the right, e.g. "Open storage".
  action?: ReactNode;
  className?: string;
}

// A banner inside a page, e.g. "This customer has tyres in storage".
export function Notice({
  tone = "info",
  title,
  children,
  icon,
  action,
  className,
}: NoticeProps) {
  const config = tones[tone];
  const Icon = icon ?? config.icon;
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "rounded-card flex flex-col gap-3 border p-4 sm:flex-row sm:items-center",
        config.classes,
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 gap-3">
        <Icon className={cn("mt-0.5 size-4 shrink-0", config.iconClass)} />
        <div className="flex min-w-0 flex-col gap-0.5 text-sm">
          <span className="font-medium">{title}</span>
          {children ? <div className="text-fg-muted">{children}</div> : null}
        </div>
      </div>
      {action ? <div className="shrink-0 max-sm:pl-7">{action}</div> : null}
    </div>
  );
}
