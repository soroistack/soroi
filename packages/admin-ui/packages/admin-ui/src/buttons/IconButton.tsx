import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "../theme/class-names";

type IconButtonProps = ComponentProps<"button"> & {
  icon: LucideIcon;
  // Required: the button has no visible text.
  label: string;
  variant?: "secondary" | "ghost";
  size?: "sm" | "md";
};

export function IconButton({
  icon: Icon,
  label,
  variant = "ghost",
  size = "md",
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "text-fg-muted hover:text-fg rounded-control inline-flex shrink-0 cursor-pointer items-center justify-center transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4",
        size === "md" ? "size-9" : "size-8",
        variant === "secondary"
          ? "border-line-strong bg-surface hover:bg-hover border"
          : "hover:bg-muted",
        className,
      )}
      {...props}
    >
      <Icon />
    </button>
  );
}
