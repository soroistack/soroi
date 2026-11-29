import type { CommandGroup, CommandItem } from "./command-types";
import { Dialog } from "@base-ui/react/dialog";
import { Command } from "cmdk";
import { Search } from "lucide-react";
import { backdropClasses } from "../overlays/popup-classes";
import { useAdmin } from "../provider/admin-context";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: readonly CommandGroup[];
  placeholder?: string;
  // For server search: called with the typed text. Pass results back in groups.
  onSearch?: (query: string) => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  groups,
  placeholder = "Search or jump to",
  onSearch,
}: CommandPaletteProps) {
  const { navigate } = useAdmin();

  function run(item: CommandItem) {
    onOpenChange(false);
    if (item.onSelect) item.onSelect();
    else if (item.href) {
      if (navigate) navigate(item.href);
      else window.location.assign(item.href);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Dialog.Portal>
        <Dialog.Backdrop className={backdropClasses} />
        <Dialog.Popup
          aria-label="Command palette"
          className="border-line bg-surface text-fg rounded-card shadow-popup fixed top-[12vh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden border transition-[scale,opacity] duration-150 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0"
        >
          <Command
            label="Command palette"
            shouldFilter={!onSearch}
            className="flex flex-col"
          >
            <div className="border-line flex items-center gap-3 border-b px-4">
              <Search className="text-fg-subtle size-4 shrink-0" />
              <Command.Input
                autoFocus
                placeholder={placeholder}
                onValueChange={onSearch}
                className="placeholder:text-fg-subtle h-12 flex-1 bg-transparent text-sm outline-none"
              />
            </div>
            <Command.List className="max-h-[min(24rem,60vh)] overflow-y-auto p-1.5">
              <Command.Empty className="text-fg-muted px-3 py-8 text-center text-sm">
                No results
              </Command.Empty>
              {groups.map((group) => (
                <Command.Group
                  key={group.label}
                  heading={group.label}
                  className="[&_[cmdk-group-heading]]:text-fg-subtle [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-xs"
                >
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Command.Item
                        key={item.id}
                        value={`${group.label} ${item.label} ${item.id}`}
                        keywords={item.keywords}
                        onSelect={() => run(item)}
                        className="data-[selected=true]:bg-muted rounded-chip flex h-9 cursor-pointer items-center gap-3 px-2.5 text-sm"
                      >
                        {Icon ? <Icon className="text-fg-muted size-4" /> : null}
                        <span className="flex-1 truncate">{item.label}</span>
                        {item.hint ? (
                          <span className="text-fg-subtle text-xs">
                            {item.hint}
                          </span>
                        ) : null}
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              ))}
            </Command.List>
          </Command>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
