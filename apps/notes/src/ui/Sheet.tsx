import type { ComponentProps } from "react";
import { cn } from "~/ui/class-names";

// A page of paper with a folded corner, like the logo. The outer div carries the shadow,
// because the clip-path that cuts the corner would also cut a shadow on the sheet itself.
export function Sheet({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className="sheet-shadow">
      <div className={cn("sheet", className)} {...props} />
    </div>
  );
}
