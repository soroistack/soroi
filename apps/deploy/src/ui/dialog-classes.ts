// Shared by Dialog and ConfirmDialog. Base UI sets the data attributes during enter and exit.
export const backdropClasses =
  "fixed inset-0 z-50 min-h-dvh bg-[oklch(0.08_0.03_262/0.6)] backdrop-blur-sm transition-opacity duration-200 data-ending-style:opacity-0 data-ending-style:duration-150 data-starting-style:opacity-0";

export const popupClasses =
  "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-5 overflow-y-auto rounded-panel border border-line-strong bg-surface-solid p-5 text-fg shadow-[0_24px_80px_-12px_oklch(0.05_0.03_262/0.8),inset_0_1px_0_oklch(1_0_0/0.05)] transition-[scale,opacity,translate] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] outline-none data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-ending-style:duration-150 data-ending-style:ease-[cubic-bezier(0.7,0,0.84,0)] data-starting-style:translate-y-[calc(-50%+12px)] data-starting-style:scale-[0.97] data-starting-style:opacity-0 sm:p-6";

export const DIALOG_WIDTHS = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
} as const;
