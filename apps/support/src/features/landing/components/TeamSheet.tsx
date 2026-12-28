import type { ReactNode } from "react";
import { Avatar, cn } from "@soroi/ui";
import { liis } from "~/features/landing/demo-inbox";

// A section on the team's side of the conversation.
export function TeamSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className="relative">
      <div className={cn("support-bubble support-team", className)}>
        {children}
      </div>
      <Avatar
        name={liis.name}
        email={liis.email}
        color={liis.color}
        className="absolute top-full right-0 mt-3 size-9 text-xs"
      />
    </div>
  );
}
