// The button that opens a property picker: a compact chip in forms, a full-width row on the issue page,
// a bare hit area around a card's icons on the board.
export const pickerTrigger = {
  chip: "inline-flex h-8 max-w-56 cursor-pointer items-center gap-2 rounded-control bg-raised/60 px-2.5 text-caption text-fg-muted transition-colors hover:bg-raised hover:text-fg data-popup-open:bg-selected data-popup-open:text-fg",
  row: "flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-sm text-fg-muted transition-colors hover:bg-raised/70 hover:text-fg data-popup-open:bg-raised data-popup-open:text-fg",
  inline:
    "relative z-10 inline-flex h-6 min-w-6 cursor-pointer items-center justify-center gap-1.5 rounded-chip px-1 transition-colors hover:bg-fg/8 data-popup-open:bg-fg/10",
} as const;

export type PickerLook = keyof typeof pickerTrigger;
