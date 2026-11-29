import type { SuiteLink } from "@soroi/suite";
import { ArrowUpRight } from "lucide-react";

export function AppTile({ link }: { link: SuiteLink }) {
  const body = (
    <>
      <img src={link.logo} alt="" className="size-11 shrink-0 rounded-xl" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{link.name}</span>
        <span className="text-fg-muted truncate text-sm">{link.job}</span>
        <span className="text-fg-subtle text-2xs mt-1 truncate font-mono">
          {new URL(link.href).host}
        </span>
      </span>
    </>
  );
  if (link.current) {
    return (
      <li className="rounded-panel border-line flex items-center gap-4 border border-dashed p-4">
        {body}
        <span className="text-fg-subtle text-caption shrink-0">
          You are here
        </span>
      </li>
    );
  }
  return (
    <li>
      <a
        href={link.href}
        className="group rounded-panel border-line bg-surface shadow-highlight hover:border-line-strong hover:bg-raised/40 flex h-full items-center gap-4 border p-4 transition-colors"
      >
        {body}
        <ArrowUpRight className="text-fg-subtle group-hover:text-fg size-4 shrink-0 self-start transition-colors" />
      </a>
    </li>
  );
}
