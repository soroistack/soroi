import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Menu } from "@base-ui/react/menu";
import { cn } from "~/ui/class-names";
import { popupClasses, popupItemClasses } from "~/ui/popup-classes";

export type DropdownMenuItem =
  | {
      kind?: "item";
      label: string;
      icon?: LucideIcon;
      onSelect: () => void;
      tone?: "danger";
      disabled?: boolean;
      shortcut?: string;
    }
  | { kind: "separator" }
  | { kind: "label"; label: string };

interface DropdownMenuProps {
  // Element that opens the menu, e.g. <IconButton>.
  trigger: ReactElement;
  items: readonly DropdownMenuItem[];
  align?: "start" | "center" | "end";
  className?: string;
}

export function DropdownMenu({
  trigger,
  items,
  align = "end",
  className,
}: DropdownMenuProps) {
  return (
    <Menu.Root>
      <Menu.Trigger render={trigger} />
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align={align} className="z-50">
          <Menu.Popup className={cn(popupClasses, "min-w-48", className)}>
            {items.map((item, index) => {
              if (item.kind === "separator") {
                return (
                  <Menu.Separator
                    key={`separator-${index}`}
                    className="bg-line mx-1 my-1 h-px"
                  />
                );
              }
              if (item.kind === "label") {
                return (
                  <div
                    key={`label-${item.label}`}
                    className="text-fg-subtle px-2.5 pt-2 pb-1 text-xs"
                  >
                    {item.label}
                  </div>
                );
              }
              const Icon = item.icon;
              return (
                <Menu.Item
                  key={item.label}
                  disabled={item.disabled}
                  onClick={item.onSelect}
                  className={cn(
                    popupItemClasses,
                    item.tone === "danger" &&
                      "text-danger data-highlighted:bg-danger/12 data-highlighted:text-danger",
                  )}
                >
                  {Icon ? <Icon /> : null}
                  <span className="flex-1">{item.label}</span>
                  {item.shortcut ? (
                    <span className="text-fg-subtle font-mono text-xs">
                      {item.shortcut}
                    </span>
                  ) : null}
                </Menu.Item>
              );
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
