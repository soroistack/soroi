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

// A menu that picks one value (status, priority, assignee) or several (labels).
// Several keeps the menu open, so a person can tick more than one.
export function Picker({
  trigger,
  options,
  selected,
  onPick,
  multiple = false,
  title,
  align = "start",
  footer,
}: {
  trigger: ReactElement;
  options: readonly PickerOption[];
  selected: readonly string[];
  onPick: (value: string) => void;
  multiple?: boolean;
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
              const content = (
                <>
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
                </>
              );
              return multiple ? (
                <Menu.CheckboxItem
                  key={option.value}
                  checked={checked}
                  onCheckedChange={() => onPick(option.value)}
                  className={popupItemClasses}
                >
                  {content}
                </Menu.CheckboxItem>
              ) : (
                <Menu.Item
                  key={option.value}
                  onClick={() => onPick(option.value)}
                  className={popupItemClasses}
                >
                  {content}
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
