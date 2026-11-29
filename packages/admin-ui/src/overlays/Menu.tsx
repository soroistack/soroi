import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import { AdminLink } from "../provider/AdminLink";
import { cn } from "../theme/class-names";
import { popupClasses, popupItemClasses } from "./popup-classes";

export type MenuItem =
  | {
      kind?: "item";
      label: string;
      icon?: LucideIcon;
      // Give onSelect to run an action, or href to go to a page.
      onSelect?: () => void;
      href?: string;
      tone?: "danger";
      disabled?: boolean;
    }
  | { kind: "separator" }
  | { kind: "label"; label: string };

interface MenuProps {
  // Element that opens the menu, e.g. <IconButton icon={Ellipsis} label="Actions" />.
  trigger: ReactElement;
  items: readonly MenuItem[];
  align?: "start" | "center" | "end";
}

export function Menu({ trigger, items, align = "end" }: MenuProps) {
  return (
    <BaseMenu.Root>
      <BaseMenu.Trigger render={trigger} />
      <BaseMenu.Portal>
        <BaseMenu.Positioner sideOffset={6} align={align} className="z-50">
          <BaseMenu.Popup className={cn(popupClasses, "min-w-48")}>
            {items.map((item, index) => {
              if (item.kind === "separator") {
                return (
                  <BaseMenu.Separator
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
              const content = (
                <>
                  {Icon ? <Icon /> : null}
                  {item.label}
                </>
              );
              const className = cn(
                popupItemClasses,
                item.tone === "danger" &&
                  "text-danger data-highlighted:bg-danger-soft [&_svg]:text-danger",
              );
              return (
                <BaseMenu.Item
                  key={item.label}
                  disabled={item.disabled}
                  onClick={item.onSelect}
                  className={className}
                  render={
                    item.href ? (
                      <AdminLink href={item.href}>{content}</AdminLink>
                    ) : undefined
                  }
                >
                  {item.href ? undefined : content}
                </BaseMenu.Item>
              );
            })}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}
