import { Menu } from "@base-ui/react/menu";
import { Check, Columns3 } from "lucide-react";
import { IconButton } from "../buttons/IconButton";
import { popupClasses, popupItemClasses } from "../overlays/popup-classes";
import { cn } from "../theme/class-names";

interface ColumnToggleProps {
  columns: readonly { id: string; label: string }[];
  hidden: ReadonlySet<string>;
  onToggle: (id: string) => void;
}

export function ColumnToggle({ columns, hidden, onToggle }: ColumnToggleProps) {
  return (
    <Menu.Root>
      <Menu.Trigger
        render={
          <IconButton icon={Columns3} label="Columns" variant="secondary" />
        }
      />
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align="end" className="z-50">
          <Menu.Popup className={cn(popupClasses, "min-w-48")}>
            <div className="text-fg-subtle px-2.5 pt-1.5 pb-1 text-xs">
              Columns
            </div>
            {columns.map((column) => (
              <Menu.CheckboxItem
                key={column.id}
                checked={!hidden.has(column.id)}
                onCheckedChange={() => onToggle(column.id)}
                closeOnClick={false}
                className={popupItemClasses}
              >
                <span className="flex size-4 items-center justify-center">
                  <Menu.CheckboxItemIndicator>
                    <Check className="text-accent!" />
                  </Menu.CheckboxItemIndicator>
                </span>
                {column.label}
              </Menu.CheckboxItem>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
