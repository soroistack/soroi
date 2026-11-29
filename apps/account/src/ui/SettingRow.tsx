import type { ReactNode } from "react";

// One line in a Section: what it is on the left, the action on the right.
// `children` opens below the line, for an edit form.
export function SettingRow({
  label,
  value,
  action,
  children,
}: {
  label: ReactNode;
  value?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
          <span className="text-sm font-medium">{label}</span>
          {value ? (
            <span className="text-fg-muted min-w-0 text-sm break-words">
              {value}
            </span>
          ) : null}
        </div>
        {action ? (
          <div className="flex shrink-0 items-center gap-2">{action}</div>
        ) : null}
      </div>
      {children}
    </div>
  );
}
