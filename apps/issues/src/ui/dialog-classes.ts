// Shared by Dialog and the issue panel. Base UI sets the data attributes during enter and exit.
export const backdropClasses =
  "fixed inset-0 z-50 min-h-dvh bg-canvas/70 backdrop-blur-sm transition-opacity duration-200 data-ending-style:opacity-0 data-ending-style:duration-150 data-starting-style:opacity-0";

export const dialogClasses =
  "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-5 overflow-y-auto rounded-panel border border-line-strong bg-surface p-5 text-fg shadow-menu transition-[scale,opacity,translate] duration-300 ease-out outline-none data-ending-style:scale-97 data-ending-style:opacity-0 data-ending-style:duration-150 data-starting-style:translate-y-[calc(-50%+12px)] data-starting-style:scale-97 data-starting-style:opacity-0 sm:p-6";

export const DIALOG_WIDTHS = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
} as const;
