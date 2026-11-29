import type { ReactNode } from "react";
import { AdminLink } from "../provider/AdminLink";
import { cn } from "../theme/class-names";

export interface PageTab<TValue extends string = string> {
  value: TValue;
  label: ReactNode;
  count?: ReactNode;
  // Makes the tab a link, e.g. to a saved view or a sub-page.
  href?: string;
}

interface PageTabsProps<TValue extends string> {
  tabs: readonly PageTab<TValue>[];
  value: TValue;
  onValueChange?: (value: TValue) => void;
  // Shown after the tabs, e.g. a "Save view" button.
  trailing?: ReactNode;
  className?: string;
}

export function PageTabs<TValue extends string>({
  tabs,
  value,
  onValueChange,
  trailing,
  className,
}: PageTabsProps<TValue>) {
  return (
    <div
      className={cn(
        "border-line flex items-center gap-6 overflow-x-auto border-b [scrollbar-width:none]",
        className,
      )}
    >
      <div role="tablist" className="flex gap-6">
        {tabs.map((tab) => {
          const active = tab.value === value;
          const classes = cn(
            "relative -mb-px flex h-11 shrink-0 cursor-pointer items-center gap-1.5 border-b-2 text-sm whitespace-nowrap transition-colors",
            active
              ? "border-accent text-fg font-medium"
              : "text-fg-muted hover:text-fg border-transparent",
          );
          const content = (
            <>
              {tab.label}
              {tab.count !== undefined ? (
                <span className="text-fg-subtle tabular-nums">
                  · {tab.count}
                </span>
              ) : null}
            </>
          );

          return tab.href ? (
            <AdminLink
              key={tab.value}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={classes}
              onClick={() => onValueChange?.(tab.value)}
            >
              {content}
            </AdminLink>
          ) : (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onValueChange?.(tab.value)}
              className={classes}
            >
              {content}
            </button>
          );
        })}
      </div>
      {trailing ? <div className="shrink-0">{trailing}</div> : null}
    </div>
  );
}
