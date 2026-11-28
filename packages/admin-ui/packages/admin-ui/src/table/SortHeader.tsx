import type { ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "../theme/class-names";

interface SortHeaderProps {
  children: ReactNode;
  direction: "asc" | "desc" | null;
  align?: "start" | "end";
  onClick: () => void;
}

export function SortHeader({
  children,
  direction,
  align,
  onClick,
}: SortHeaderProps) {
  const Arrow = direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "hover:text-fg group/sort -mx-1 inline-flex cursor-pointer items-center gap-1 rounded-sm px-1 align-middle transition-colors",
        direction && "text-fg font-medium",
        align === "end" && "flex-row-reverse",
      )}
    >
      {children}
      <Arrow
        className={cn(
          "size-3",
          !direction && "opacity-0 transition-opacity group-hover/sort:opacity-60",
        )}
      />
    </button>
  );
}
