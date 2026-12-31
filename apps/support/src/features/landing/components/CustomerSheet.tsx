import type { ReactNode } from "react";
import { Avatar, cn } from "@soroi/ui";
import { grete } from "~/features/landing/demo-inbox";

// A section on the customer's side of the conversation.
export function CustomerSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className="relative">
      <div className={cn("support-bubble support-customer", className)}>
        {children}
      </div>
      <Avatar
        name={null}
        email={grete.conversation.customerEmail}
        className="bg-surface absolute top-full left-0 mt-3 size-9 text-xs"
      />
    </div>
  );
}
