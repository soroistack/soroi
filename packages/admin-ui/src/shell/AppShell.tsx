import type { ReactNode } from "react";
import { useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Menu } from "lucide-react";
import { IconButton } from "../buttons/IconButton";
import { cn } from "../theme/class-names";

interface AppShellProps {
  // A <Sidebar>. It is fixed on desktop and opens as a drawer on mobile.
  sidebar: ReactNode;
  // Shown in the mobile top bar, usually the app name.
  mobileTitle?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function AppShell({
  sidebar,
  mobileTitle,
  children,
  className,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className={cn("bg-canvas text-fg min-h-dvh", className)}>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-62 lg:block">
        {sidebar}
      </aside>

      <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <header className="bg-sidebar text-sidebar-fg sticky top-0 z-30 flex h-14 items-center gap-2 px-2 lg:hidden">
          <Dialog.Trigger
            render={
              <IconButton
                icon={Menu}
                label="Open menu"
                className="text-sidebar-fg hover:bg-sidebar-active hover:text-sidebar-fg"
              />
            }
          />
          <div className="min-w-0 truncate text-sm font-medium">
            {mobileTitle}
          </div>
        </header>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/40 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 lg:hidden" />
          <Dialog.Popup
            aria-label="Menu"
            // Closes the drawer after a nav link is followed.
            onClick={(event) => {
              if ((event.target as HTMLElement).closest("a")) {
                setDrawerOpen(false);
              }
            }}
            className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] transition-transform duration-300 ease-out outline-none data-ending-style:-translate-x-full data-starting-style:-translate-x-full lg:hidden"
          >
            {sidebar}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="lg:pl-62">{children}</div>
    </div>
  );
}
