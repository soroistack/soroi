import type { ReactNode } from "react";
import type { ReferenceTarget } from "~/features/reference/components/ReferenceLink";
import type { ReferenceBase } from "~/features/reference/reference-base";
import { MethodTag } from "~/features/reference/components/MethodTag";
import { ReferenceLink } from "~/features/reference/components/ReferenceLink";

export function NavItem({
  base,
  to,
  method,
  onNavigate,
  children,
}: {
  base: ReferenceBase;
  to: ReferenceTarget;
  method?: string;
  onNavigate: () => void;
  children: ReactNode;
}) {
  return (
    <li>
      <ReferenceLink
        base={base}
        to={to}
        onClick={onNavigate}
        className="rounded-control text-fg-muted hover:text-fg data-[status=active]:bg-raised data-[status=active]:text-fg flex min-h-11 items-center justify-between gap-3 px-3 text-sm transition-colors duration-150 lg:min-h-8 lg:py-1"
      >
        <span className="min-w-0 truncate">{children}</span>
        {method ? (
          <MethodTag method={method} short className="text-2xs" />
        ) : null}
      </ReferenceLink>
    </li>
  );
}
