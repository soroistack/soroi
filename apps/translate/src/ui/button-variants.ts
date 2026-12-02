import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";

// Shared by Button and by links that must look like buttons.
export const buttonVariants = cva(
  "rounded-control relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow,scale] duration-150 ease-out select-none active:not-disabled:scale-97 disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-accent text-accent-ink shadow-button hover:not-disabled:shadow-button-hover",
        secondary:
          "border-line-strong bg-raised/70 text-fg hover:not-disabled:border-accent/50 hover:not-disabled:bg-raised border",
        ghost:
          "text-fg-muted hover:not-disabled:bg-raised/70 hover:not-disabled:text-fg",
        branch:
          "border-plasma/40 bg-plasma/12 text-plasma hover:not-disabled:bg-plasma hover:not-disabled:text-canvas border",
        danger:
          "border-danger/40 bg-danger/12 text-danger hover:not-disabled:bg-danger hover:not-disabled:text-canvas border",
      },
      size: {
        sm: "text-caption h-8 px-3",
        md: "h-10 px-4 text-sm",
        icon: "size-8",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export type ButtonVariantProps = VariantProps<typeof buttonVariants>;
