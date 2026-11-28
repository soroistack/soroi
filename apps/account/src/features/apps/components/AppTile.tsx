import type { SuiteLink } from "@soroi/suite";

export function AppTile({ link }: { link: SuiteLink }) {
  return (
    <li>
      <a
        href={link.href}
        className="rounded-panel border-line bg-surface hover:bg-raised flex items-center gap-3 border p-4 transition-colors"
      >
        <img src={link.logo} alt="" className="size-10 rounded-lg" />
        <span className="flex min-w-0 flex-col">
          <span className="font-medium">{link.name}</span>
          <span className="text-fg-subtle truncate text-sm">{link.job}</span>
        </span>
      </a>
    </li>
  );
}
