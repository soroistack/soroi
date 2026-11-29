// Shared look for menus and popovers. Base UI sets the data attributes during enter and exit.
export const popupClasses =
  "z-50 origin-(--transform-origin) rounded-control border border-line-strong bg-surface p-1 text-sm text-fg shadow-menu outline-none transition-[scale,opacity] duration-200 ease-out data-ending-style:scale-96 data-ending-style:opacity-0 data-ending-style:duration-100 data-starting-style:scale-96 data-starting-style:opacity-0";

export const popupItemClasses =
  "flex min-h-8 cursor-default items-center gap-2.5 rounded-chip px-2.5 text-fg-muted outline-none select-none data-disabled:opacity-40 data-highlighted:bg-raised data-highlighted:text-fg";
