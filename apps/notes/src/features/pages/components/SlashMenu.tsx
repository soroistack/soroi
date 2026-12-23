import type { BlockCommand } from "~/features/pages/components/block-commands";
import type { MenuListProps } from "~/features/pages/components/suggestion-menu";
import { cn, Kbd } from "@soroi/ui";
import {
  isMac,
  shortcutLabel,
} from "~/features/pages/components/shortcut-label";

export function SlashMenu({
  items,
  index,
  onPick,
}: MenuListProps<BlockCommand>) {
  if (items.length === 0) return null;
  const mac = isMac();
  return (
    <div className="rounded-control bg-surface shadow-menu animate-pop-in z-50 flex w-64 flex-col p-1">
      {items.map((item, i) => (
        <button
          key={item.id}
          type="button"
          onMouseDown={(event) => {
            event.preventDefault();
            onPick(item);
          }}
          className={cn(
            "rounded-chip flex cursor-pointer items-center gap-2.5 px-2.5 py-1.5 text-left text-sm",
            i === index && "bg-raised",
          )}
        >
          <item.icon className="text-fg-subtle size-4 shrink-0" />
          <span className="flex-1 truncate">{item.label}</span>
          {item.keys && (
            <Kbd className="max-sm:hidden">{shortcutLabel(item.keys, mac)}</Kbd>
          )}
        </button>
      ))}
    </div>
  );
}
