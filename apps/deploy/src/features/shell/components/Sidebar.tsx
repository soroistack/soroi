import { SidebarNav } from "~/features/shell/components/SidebarNav";
import { Wordmark } from "~/features/shell/components/Wordmark";

export function Sidebar() {
  return (
    <aside className="glass sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 overflow-y-auto border-y-0 border-l-0 px-3 py-4 lg:flex">
      <div className="px-2 pt-1">
        <Wordmark />
      </div>
      <SidebarNav layoutId="sidebar" />
      <p className="text-fg-subtle mt-auto px-3 font-mono text-[0.6875rem]">
        Mission control for Hetzner
      </p>
    </aside>
  );
}
