import { useAppList } from "@soroi/ui";
import { useMatch } from "@tanstack/react-router";
import { Command, useCommandState } from "cmdk";
import { LayoutGrid } from "lucide-react";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const itemClasses =
  "rounded-control text-fg-muted data-[selected=true]:bg-raised data-[selected=true]:text-fg flex h-11 cursor-pointer items-center gap-3 px-3 text-sm transition-colors duration-100";

// The other Soroi apps. Selecting one leaves this app, so it is a full page load.
export function SuiteAppCommands({
  groupClassName,
}: {
  groupClassName: string;
}) {
  const pinnedApps = useMatch({
    from: "/_app",
    shouldThrow: false,
    select: (match) => match.context.user?.pinnedApps,
  });
  const searching = useCommandState((state) => state.search !== "");
  const { links, folded, setExpanded } = useAppList(
    "deploy",
    SOROI_DOMAIN,
    pinnedApps ?? [],
    searching,
  );
  return (
    <Command.Group heading="Soroi apps" className={groupClassName}>
      {links
        .filter((link) => !link.current)
        .map((link) => (
          <Command.Item
            key={link.id}
            value={`app ${link.name} ${link.job}`}
            onSelect={() => window.location.assign(link.href)}
            className={itemClasses}
          >
            <img src={link.logo} alt="" className="size-6 rounded-md" />
            <span>{link.name}</span>
            <span className="text-fg-subtle truncate text-xs">{link.job}</span>
          </Command.Item>
        ))}
      {folded ? (
        <Command.Item
          value="more apps"
          onSelect={() => setExpanded(true)}
          className={itemClasses}
        >
          <LayoutGrid className="text-fg-subtle size-6 p-1" />
          More apps
        </Command.Item>
      ) : null}
    </Command.Group>
  );
}
