import type { ReactNode } from "react";
import { Avatar } from "@soroi/ui";
import { ChevronsUpDown } from "lucide-react";
import { liis } from "~/features/landing/demo-messages";

// The top line of the app: the open workspace on the left, Liis on the right.
export function HeroBar({
  workspace,
  children,
}: {
  workspace: string;
  children?: ReactNode;
}) {
  return (
    <div className="chat-hero-bar flex h-12 items-center gap-2 pr-3 pl-4 text-sm">
      <p className="flex shrink-0 items-center gap-1.5 font-medium">
        {workspace}
        <ChevronsUpDown className="text-fg-subtle size-3.5" />
      </p>
      <div className="min-w-0 flex-1">{children}</div>
      <Avatar
        name={liis.name}
        email={liis.email}
        color={liis.color}
        className={children ? "size-6 max-sm:hidden" : "size-6"}
      />
    </div>
  );
}
