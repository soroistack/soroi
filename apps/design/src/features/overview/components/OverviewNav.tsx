export type NavItem = {
  id: string;
  label: string;
  count: number;
  alert?: boolean;
};

export function OverviewNav({ items }: { items: NavItem[] }) {
  return (
    <nav
      aria-label="Sections"
      className="sticky top-6 hidden flex-col gap-0.5 self-start lg:flex"
    >
      {items.map((item) => (
        <a
          key={item.id}
          href={`#${item.id}`}
          className="text-fg-muted hover:bg-raised hover:text-fg flex h-8 items-center justify-between gap-3 rounded-lg px-2.5 text-sm transition-colors"
        >
          {item.label}
          <span
            className={
              item.alert
                ? "text-warn font-mono text-xs tabular-nums"
                : "text-fg-subtle font-mono text-xs tabular-nums"
            }
          >
            {item.count}
          </span>
        </a>
      ))}
    </nav>
  );
}
