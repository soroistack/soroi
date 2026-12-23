import type { ComponentProps } from "react";
import { cn } from "@soroi/ui";

// A round icon button on the dark viewer.
export function ViewerButton({
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-white/85 transition-colors hover:bg-white/12 hover:text-white disabled:opacity-40 [&_svg]:size-5",
        className,
      )}
      {...props}
    />
  );
}
