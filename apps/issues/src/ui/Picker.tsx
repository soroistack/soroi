import type { ReactElement, ReactNode } from "react";
import { Menu } from "@base-ui/react/menu";
import { Icon } from "~/ui/Icon";
import { popupClasses, popupItemClasses } from "~/ui/popup-classes";

export interface PickerOption {
  value: string;
  label: string;
  icon?: ReactNode;
  hint?: string;
}

// A menu that picks one value: status, priority or assignee.
export function Picker({
  trigger,
  options,
  selected,
  onPick,
  title,
  align = "start",
  footer,
}: {
  trigger: ReactElement;
  options: readonly PickerOption[];
  selected: readonly string[];
  onPick: (value: string) => void;
  title?: string;
  align?: "start" | "center" | "end";
  footer?: ReactNode;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger render={trigger} />
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align={align} className="z-50">
          <Menu.Popup
            className={`${popupClasses} max-h-80 min-w-52 overflow-y-auto`}
          >
            {title ? (
              <div className="text-fg-subtle px-2.5 pt-1.5 pb-1 text-xs">
                {title}
              </div>
            ) : null}
            {options.map((option) => {
              const checked = selected.includes(option.value);
              return (
                <Menu.Item
                  key={option.value}
                  onClick={() => onPick(option.value)}
                  className={popupItemClasses}
                >
                  {option.icon}
                  <span className="min-w-0 flex-1 truncate">
                    {option.label}
                  </span>
                  {option.hint ? (
                    <span className="text-fg-subtle font-mono text-xs">
                      {option.hint}
                    </span>
                  ) : null}
                  <Icon
                    name="check"
                    className={`text-accent-fg size-3.5 ${checked ? "" : "invisible"}`}
                  />
                </Menu.Item>
              );
            })}
            {footer}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
