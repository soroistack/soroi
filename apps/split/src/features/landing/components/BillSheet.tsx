import type { ComponentProps } from "react";
import { cn } from "@soroi/ui";

export function BillSheet({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className="split-bill-shadow">
      <div className={cn("split-bill", className)} {...props} />
    </div>
  );
}
