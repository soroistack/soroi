import type { ReactNode } from "react";
import { cn } from "../theme/class-names";

interface SidebarProps {
  // A <SidebarBrand>.
  brand?: ReactNode;
  // A <SidebarSearch>, or any element that opens search.
  search?: ReactNode;
  // A <SidebarUser>, pinned to the bottom.
  footer?: ReactNode;
  // The app's own nav: <NavItem> and <NavGroup> elements.
  children: ReactNode;
  className?: string;
}

export function Sidebar({
  brand,
  search,
  footer,
  children,
  className,
}: SidebarProps) {
  return (
    <div
      className={cn(
        "bg-sidebar text-sidebar-fg flex h-full flex-col gap-4 p-4",
        className,
      )}
    >
      {brand}
      {search}
      <nav
        aria-label="Main"
        className="-mx-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1 [scrollbar-width:none]"
      >
        {children}
      </nav>
      {footer}
    </div>
  );
}
