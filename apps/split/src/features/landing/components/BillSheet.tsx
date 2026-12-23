import type { ComponentProps } from "react";
import { cn } from "@soroi/ui";

// A section looks like a bill torn off the roll. The outer div carries the shadow, because the
// mask that cuts the torn edge would also cut a shadow on the bill itself.
export function BillSheet({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className="split-bill-shadow">
      <div className={cn("split-bill", className)} {...props} />
    </div>
  );
}
