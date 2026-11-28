import { Menu } from "@base-ui/react/menu";
import { LogOut } from "lucide-react";
import { signOut as signOutEverywhere } from "~/features/accounts/session-guards";
import { accountUrl } from "~/platform/account-links";

async function signOut() {
  await signOutEverywhere();
  window.location.assign(accountUrl("/login"));
}

export function AccountMenu({ name, email }: { name: string; email: string }) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Account"
        className="border-line-strong bg-raised text-fg-muted hover:border-accent/50 hover:text-fg grid size-9 cursor-pointer place-items-center rounded-full border font-medium transition-colors"
      >
        {initial}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          side="bottom"
          align="end"
          sideOffset={8}
          className="z-50"
        >
          <Menu.Popup className="rounded-control border-line-strong bg-surface shadow-menu min-w-56 origin-(--transform-origin) border p-1 text-sm transition-[scale,opacity] duration-150 data-ending-style:scale-96 data-ending-style:opacity-0 data-starting-style:scale-96 data-starting-style:opacity-0">
            <div className="px-2.5 py-2">
              <p className="text-fg font-medium">{name}</p>
              <p className="text-caption text-fg-subtle">{email}</p>
            </div>
            <Menu.Separator className="bg-line my-1 h-px" />
            <Menu.Item
              onClick={() => void signOut()}
              className="text-fg-muted data-highlighted:bg-raised data-highlighted:text-fg flex h-9 cursor-default items-center gap-2.5 rounded-lg px-2.5 outline-none select-none"
            >
              <LogOut className="size-4" />
              Sign out
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
