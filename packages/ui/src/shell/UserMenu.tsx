import type { MemberColorId } from "@soroi/suite";
import { useCallback, useRef, useState } from "react";
import { appUrl } from "@soroi/suite";
import { LogOut, UserRound } from "lucide-react";

import type { UserMenuItem } from "./user-menu-item";
import { cn } from "../class-names";
import { Avatar } from "../display/Avatar";
import { MenuItem } from "./MenuItem";
import { useDismiss } from "./use-dismiss";
import { useUiText } from "../text/ui-text";

// The avatar opens this app's menu: the app's own entries, then account settings in
// Soroi Account and sign-out. Signing out ends the shared session for every app.
export function UserMenu({
  user,
  domain,
  onSignOut,
  items = [],
}: {
  user: { email: string; name: string | null; color?: MemberColorId | null };
  domain: string;
  onSignOut: () => Promise<unknown>;
  items?: UserMenuItem[];
}) {
  const text = useUiText();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, root, close);

  const fixed: UserMenuItem[] = [
    {
      label: text.accountSettings,
      icon: UserRound,
      href: appUrl("account", domain, "/profile"),
    },
    {
      label: text.signOut,
      icon: LogOut,
      onSelect: async () => {
        await onSignOut();
        window.location.assign(appUrl("account", domain, "/login"));
      },
    },
  ];

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={text.yourMenu}
        title={user.email}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "grid size-9 cursor-pointer place-items-center rounded-full transition-shadow",
          open ? "shadow-focus" : "hover:shadow-focus",
        )}
      >
        <Avatar
          name={user.name}
          email={user.email}
          color={user.color}
          className="size-8"
        />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={text.yourMenu}
          className="border-line-strong bg-surface shadow-menu animate-pop-in rounded-panel absolute top-full right-0 z-50 mt-1.5 w-64 origin-top-right border p-1.5"
        >
          <div className="flex items-center gap-3 px-2.5 pt-1.5 pb-2.5">
            <Avatar
              name={user.name}
              email={user.email}
              color={user.color}
              className="size-9"
            />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium">
                {user.name ?? user.email}
              </span>
              {user.name ? (
                <span className="text-fg-subtle text-caption truncate">
                  {user.email}
                </span>
              ) : null}
            </div>
          </div>
          <div className="bg-line mx-1 mb-1 h-px" />
          <ul role="none" className="flex flex-col">
            {items.map((item) => (
              <MenuItem key={item.label} item={item} onDone={close} />
            ))}
          </ul>
          {items.length > 0 ? <div className="bg-line mx-1 my-1 h-px" /> : null}
          <ul role="none" className="flex flex-col">
            {fixed.map((item) => (
              <MenuItem key={item.label} item={item} onDone={close} />
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
