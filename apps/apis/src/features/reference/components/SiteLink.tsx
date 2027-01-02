import type { ReactNode } from "react";
import type { ReferenceTarget } from "~/features/reference/reference-base";
import { siteAddress } from "~/features/reference/site-address";

export function SiteLink({
  current,
  to,
  className,
  onClick,
  children,
}: {
  current: string;
  to: ReferenceTarget;
  className?: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  const address = siteAddress(to);
  const active = address === current;
  return (
    <a
      href={address}
      className={className}
      onClick={onClick}
      data-status={active ? "active" : undefined}
      aria-current={active ? "page" : undefined}
    >
      {children}
    </a>
  );
}
