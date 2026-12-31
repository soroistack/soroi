import type { ReactNode } from "react";
import { Avatar } from "@soroi/ui";
import { ChevronsUpDown } from "lucide-react";
import { liis } from "~/features/landing/demo-messages";

export function HeroBar({
  space,
  children,
}: {
  space: string;
  children?: ReactNode;
}) {
  return (
    <div className="bg-surface flex h-12 items-center gap-2 pr-3 pl-4 text-sm">
      <p className="flex shrink-0 items-center gap-1.5 font-medium">
        {space}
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
