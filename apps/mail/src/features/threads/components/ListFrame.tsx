import type { ReactNode } from "react";
import { focusOnOpen } from "~/features/shell/look";
import { LabelColumn } from "~/features/threads/components/LabelColumn";

export function ListFrame({
  top,
  children,
}: {
  top: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <div className="mx-auto flex min-h-14 w-full max-w-7xl shrink-0 flex-wrap items-center gap-x-2 px-3 py-2 sm:px-6">
        {top}
      </div>
      <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 gap-4 px-1 sm:px-6">
        <LabelColumn />
        <div
          data-page
          ref={focusOnOpen}
          tabIndex={-1}
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto pb-4 outline-none"
        >
          {children}
        </div>
      </div>
    </>
  );
}
