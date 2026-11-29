import type { UserMenuItem } from "./user-menu-item";

const ROW =
  "text-fg-muted hover:bg-raised hover:text-fg focus-visible:bg-raised focus-visible:text-fg flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-left text-sm outline-none [&_svg]:size-4 [&_svg]:shrink-0";

export function MenuItem({
  item,
  onDone,
}: {
  item: UserMenuItem;
  onDone: () => void;
}) {
  const Icon = item.icon;
  const content = (
    <>
      {Icon ? <Icon className="text-fg-subtle" /> : null}
      {item.label}
    </>
  );
  return (
    <li role="none">
      {item.href ? (
        <a role="menuitem" href={item.href} onClick={onDone} className={ROW}>
          {content}
        </a>
      ) : (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onDone();
            item.onSelect?.();
          }}
          className={ROW}
        >
          {content}
        </button>
      )}
    </li>
  );
}
