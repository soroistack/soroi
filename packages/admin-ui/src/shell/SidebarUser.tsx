import type { ReactNode } from "react";
import { LogOut } from "lucide-react";
import { Avatar } from "../display/Avatar";

interface SidebarUserProps {
  name: string;
  role?: ReactNode;
  avatarUrl?: string;
  onSignOut?: () => void;
  // Extra controls next to sign out, e.g. a theme switch.
  actions?: ReactNode;
}

export function SidebarUser({
  name,
  role,
  avatarUrl,
  onSignOut,
  actions,
}: SidebarUserProps) {
  return (
    <div className="bg-sidebar-field rounded-control flex items-center gap-3 p-2.5">
      <Avatar name={name} src={avatarUrl} tone="sidebar" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm leading-tight">{name}</span>
        {role ? (
          <span className="text-sidebar-muted truncate text-xs">{role}</span>
        ) : null}
      </div>
      {actions}
      {onSignOut ? (
        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign out"
          title="Sign out"
          className="text-sidebar-muted hover:text-sidebar-fg rounded-chip flex size-8 cursor-pointer items-center justify-center transition-colors"
        >
          <LogOut className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
