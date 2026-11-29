import type { ReactNode } from "react";
import { AdminLink } from "../provider/AdminLink";

interface SidebarBrandProps {
  name: ReactNode;
  subtitle?: ReactNode;
  // A string shows as a letter on the accent colour. Pass an <img> or <svg> for a real logo.
  logo?: ReactNode;
  href?: string;
}

export function SidebarBrand({
  name,
  subtitle,
  logo,
  href = "/",
}: SidebarBrandProps) {
  return (
    <AdminLink
      href={href}
      className="rounded-control flex items-center gap-3 px-1.5 py-1"
    >
      {typeof logo === "string" ? (
        <span className="bg-accent text-accent-fg rounded-control flex size-8 shrink-0 items-center justify-center text-sm font-semibold">
          {logo}
        </span>
      ) : (
        logo
      )}
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm leading-tight font-semibold">
          {name}
        </span>
        {subtitle ? (
          <span className="text-sidebar-muted truncate text-xs">
            {subtitle}
          </span>
        ) : null}
      </span>
    </AdminLink>
  );
}
