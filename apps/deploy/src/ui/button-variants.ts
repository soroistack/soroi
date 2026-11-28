import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";

// Shared by Button and by links that must look like buttons.
export const buttonVariants = cva(
  "rounded-control relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow,scale] duration-150 ease-out select-none active:not-disabled:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-ion text-ion-ink shadow-[inset_0_1px_0_oklch(1_0_0/0.35)] hover:not-disabled:shadow-[inset_0_1px_0_oklch(1_0_0/0.35),0_0_24px_-4px_var(--color-ion)]",
        secondary:
          "border-line-strong bg-raised/70 text-fg hover:not-disabled:border-ion/50 hover:not-disabled:bg-raised border",
        ghost:
          "text-fg-muted hover:not-disabled:bg-raised/70 hover:not-disabled:text-fg",
        danger:
          "border-danger/40 bg-danger/12 text-danger hover:not-disabled:bg-danger hover:not-disabled:text-canvas border hover:not-disabled:shadow-[0_0_24px_-4px_var(--color-danger)]",
      },
      size: {
        sm: "h-8 px-3 text-[0.8125rem]",
        md: "h-10 px-4 text-sm",
        lg: "h-12 px-5 text-base",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export type ButtonVariantProps = VariantProps<typeof buttonVariants>;
