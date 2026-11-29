export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow,scale] duration-150 ease-out select-none active:not-disabled:scale-97 disabled:cursor-not-allowed disabled:opacity-50";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-accent-ink shadow-button hover:not-disabled:shadow-button-hover",
  secondary:
    "border border-line-strong bg-raised/70 text-fg hover:not-disabled:border-accent/50 hover:not-disabled:bg-raised",
  danger:
    "border border-danger/40 bg-danger/10 text-danger hover:not-disabled:bg-danger hover:not-disabled:text-canvas hover:not-disabled:shadow-glow-danger",
  ghost:
    "text-fg-muted hover:not-disabled:bg-raised/70 hover:not-disabled:text-fg",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-caption",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-5 text-base",
};

// buttonClasses is shared by Button and by links that look like buttons.
export function buttonClasses(
  variant: ButtonVariant = "secondary",
  size: ButtonSize = "md",
) {
  return `${base} ${variants[variant]} ${sizes[size]}`;
}
