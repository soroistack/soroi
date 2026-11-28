import clsx from "clsx";

export function buttonClasses(
  variant: "primary" | "secondary",
  size: "md" | "lg" = "md",
) {
  return clsx(
    "rounded-control inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap transition-[background-color,border-color,scale] duration-150 active:scale-97",
    size === "md" ? "h-9 px-3.5 text-sm" : "h-11 px-5 text-base",
    variant === "primary"
      ? "bg-ink text-ink-fg hover:bg-ink/85"
      : "border-line-strong bg-surface hover:bg-raised border",
  );
}
