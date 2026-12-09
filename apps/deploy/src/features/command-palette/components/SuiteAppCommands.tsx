import { suiteLinks } from "@soroi/suite";
import { Command } from "cmdk";
import { useT } from "~/features/i18n/use-t";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// The other Soroi apps. Selecting one leaves this app, so it is a full page load.
export function SuiteAppCommands({
  groupClassName,
}: {
  groupClassName: string;
}) {
  const t = useT();
  return (
    <Command.Group
      heading={t("commandPalette.suiteAppCommands.soroiApps")}
      className={groupClassName}
    >
      {suiteLinks("deploy", SOROI_DOMAIN)
        .filter((link) => !link.current)
        .map((link) => (
          <Command.Item
            key={link.id}
            value={`app ${link.name} ${link.job}`}
            onSelect={() => window.location.assign(link.href)}
            className="rounded-control text-fg-muted data-[selected=true]:bg-raised data-[selected=true]:text-fg flex h-11 cursor-pointer items-center gap-3 px-3 text-sm transition-colors duration-100"
          >
            <img src={link.logo} alt="" className="size-6 rounded-md" />
            <span>{link.name}</span>
            <span className="text-fg-subtle truncate text-xs">{link.job}</span>
          </Command.Item>
        ))}
    </Command.Group>
  );
}
