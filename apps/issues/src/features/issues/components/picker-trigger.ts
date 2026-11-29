// The button that opens a property picker: a compact chip in forms, a full-width row in the issue panel.
export const pickerTrigger = {
  chip: "inline-flex h-8 max-w-56 cursor-pointer items-center gap-2 rounded-control border border-line-strong bg-raised/50 px-2.5 text-caption text-fg-muted transition-colors hover:border-fg-subtle/60 hover:text-fg data-popup-open:border-accent/60 data-popup-open:text-fg",
  row: "flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-sm text-fg-muted transition-colors hover:bg-raised/70 hover:text-fg data-popup-open:bg-raised data-popup-open:text-fg",
} as const;

export type PickerLook = keyof typeof pickerTrigger;
