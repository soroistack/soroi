// Shared look for menus, select lists and popovers. Base UI sets the data attributes during enter and exit.
export const popupClasses =
  "z-50 origin-(--transform-origin) rounded-control border border-line bg-surface p-1 text-sm text-fg shadow-popup outline-none transition-[scale,opacity] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0";

export const popupItemClasses =
  "flex min-h-8 cursor-default items-center gap-2.5 rounded-chip px-2.5 text-fg outline-none select-none data-disabled:opacity-40 data-highlighted:bg-muted [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-fg-muted";

export const backdropClasses =
  "fixed inset-0 z-50 bg-black/40 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0";
