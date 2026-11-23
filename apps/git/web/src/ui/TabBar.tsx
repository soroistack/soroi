import { Link } from "./Link";

export type Tab = { label: string; href: string; active: boolean; count?: number };

export function TabBar({ tabs, className = "" }: { tabs: Tab[]; className?: string }) {
  return (
    <nav className={`flex [scrollbar-width:none] gap-1 overflow-x-auto border-b border-line ${className}`}>
      {tabs.map((t) => (
        <Link
          key={t.label}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={`relative flex h-10 shrink-0 items-center gap-2 rounded-t-chip px-3 text-sm whitespace-nowrap transition-colors focus-visible:-outline-offset-2 ${t.active ? "font-medium text-fg" : "text-fg-muted hover:text-fg"}`}
        >
          {t.label}
          {t.count !== undefined && (
            <span className={`rounded-chip px-1.5 font-mono text-2xs leading-5 ${t.active ? "bg-accent/15 text-accent" : "bg-raised text-fg-muted"}`}>{t.count}</span>
          )}
          {t.active && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent shadow-glow-accent" />}
        </Link>
      ))}
    </nav>
  );
}
