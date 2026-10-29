import type { ComponentProps, ReactNode } from "react";
import { cn } from "~/ui/class-names";

type IconButtonProps = Omit<ComponentProps<"button">, "children"> & {
  // Accessible name. Icon-only buttons need it.
  label: string;
  icon: ReactNode;
  size?: "sm" | "md";
};

export function IconButton({
  label,
  icon,
  size = "md",
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(
        "rounded-control text-fg-muted hover:bg-raised/80 hover:text-fg inline-flex shrink-0 cursor-pointer items-center justify-center transition-[background-color,color,scale] duration-150 active:scale-[0.94] disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:shrink-0",
        size === "sm" ? "size-8 [&_svg]:size-4" : "size-10 [&_svg]:size-[18px]",
        className,
      )}
      {...props}
    >
      {icon}
    </button>
  );
}
