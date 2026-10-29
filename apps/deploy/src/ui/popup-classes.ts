// Shared look for menus, select lists and popovers. Base UI sets the data attributes during enter and exit.
export const popupClasses =
  "z-50 origin-(--transform-origin) rounded-control border border-line-strong bg-surface-solid p-1 text-sm text-fg shadow-[0_16px_48px_-12px_oklch(0.05_0.03_262/0.7),inset_0_1px_0_oklch(1_0_0/0.05)] outline-none transition-[scale,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] data-ending-style:scale-[0.96] data-ending-style:opacity-0 data-ending-style:duration-100 data-starting-style:scale-[0.96] data-starting-style:opacity-0";

export const popupItemClasses =
  "flex min-h-9 cursor-default items-center gap-2.5 rounded-[7px] px-2.5 text-fg-muted outline-none select-none data-disabled:opacity-40 data-highlighted:bg-raised data-highlighted:text-fg [&_svg]:size-4 [&_svg]:shrink-0";
