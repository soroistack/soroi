import { useT } from "~/features/i18n/use-t";
import { SidebarNav } from "~/features/shell/components/SidebarNav";

export function Sidebar() {
  const t = useT();
  return (
    <aside className="glass sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-60 shrink-0 flex-col gap-6 overflow-y-auto border-y-0 border-l-0 px-3 py-4 lg:flex">
      <SidebarNav layoutId="sidebar" />
      <p className="text-fg-subtle mt-auto px-3 font-mono text-[0.6875rem]">
        {t("shell.sidebar.yourAppsYourServer")}
      </p>
    </aside>
  );
}
