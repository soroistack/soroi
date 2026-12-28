/** Mail has no borders: fields and buttons stand out by their fill, and focus is a brighter one. */
export const fieldLook =
  "rounded-control bg-raised/70 hover:bg-raised focus:bg-accent/12 placeholder:text-fg-subtle w-full min-w-0 px-3 text-sm transition-colors outline-none";

export const softButton =
  "border-0 bg-raised/70 hover:not-disabled:bg-accent/12";

/** A page that scrolls by itself takes the focus when it opens, so the arrow keys and Space scroll it. */
export const focusOnOpen = (element: HTMLElement | null) =>
  element?.focus({ preventScroll: true });
