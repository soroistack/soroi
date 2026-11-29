import type { SuiteLink } from "@soroi/suite";

import { cn } from "../class-names";

export function AppTile({ link }: { link: SuiteLink }) {
  return (
    <li role="none">
      <a
        role="menuitem"
        href={link.href}
        title={`${link.name}: ${link.job}`}
        aria-current={link.current ? "page" : undefined}
        className={cn(
          "rounded-control hover:bg-raised focus-visible:bg-raised flex flex-col items-center gap-1.5 px-1 pt-3 pb-2 text-center outline-none",
          link.current && "bg-raised/70",
        )}
      >
        <img src={link.logo} alt="" className="size-10 rounded-xl" />
        <span className="text-caption text-fg w-full truncate">
          {link.name.replace(/^Soroi /, "")}
        </span>
      </a>
    </li>
  );
}
