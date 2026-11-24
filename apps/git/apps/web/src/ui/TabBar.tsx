import { Link } from "~/ui/Link";

export interface Tab {
  label: string;
  href: string;
  active: boolean;
  count?: number;
}

export function TabBar({
  tabs,
  className = "",
}: {
  tabs: Tab[];
  className?: string;
}) {
  return (
    <nav
      className={`border-line flex [scrollbar-width:none] gap-1 overflow-x-auto border-b ${className}`}
    >
      {tabs.map((t) => (
        <Link
          key={t.label}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={`rounded-t-chip relative flex h-10 shrink-0 items-center gap-2 px-3 text-sm whitespace-nowrap transition-colors focus-visible:-outline-offset-2 ${t.active ? "text-fg font-medium" : "text-fg-muted hover:text-fg"}`}
        >
          {t.label}
          {t.count !== undefined && (
            <span
              className={`rounded-chip text-2xs px-1.5 font-mono leading-5 ${t.active ? "bg-accent/15 text-accent" : "bg-raised text-fg-muted"}`}
            >
              {t.count}
            </span>
          )}
          {t.active && (
            <span className="bg-accent shadow-glow-accent absolute inset-x-2 -bottom-px h-0.5 rounded-full" />
          )}
        </Link>
      ))}
    </nav>
  );
}
