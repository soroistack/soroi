export const fieldLook =
  "rounded-control bg-raised/70 hover:bg-raised focus:bg-accent/12 placeholder:text-fg-subtle w-full min-w-0 px-3 text-sm transition-colors outline-none";

export const noAutofill = {
  autoComplete: "off",
  "data-bwignore": "true",
  "data-1p-ignore": "true",
  "data-lpignore": "true",
} as const;

export const softButton =
  "border-0 bg-raised/70 hover:not-disabled:bg-accent/12";

export const focusOnOpen = (element: HTMLElement | null) =>
  element?.focus({ preventScroll: true });

export const showTab = (tab: HTMLElement | null) =>
  tab?.scrollIntoView({ block: "nearest", inline: "nearest" });
