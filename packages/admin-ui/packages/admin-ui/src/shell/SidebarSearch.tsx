import { Search } from "lucide-react";

interface SidebarSearchProps {
  onClick: () => void;
  placeholder?: string;
  shortcut?: string;
}

export function SidebarSearch({
  onClick,
  placeholder = "Search",
  shortcut = "⌘K",
}: SidebarSearchProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-sidebar-field text-sidebar-muted hover:text-sidebar-fg rounded-control flex h-9 w-full cursor-pointer items-center gap-2.5 px-3 text-sm transition-colors"
    >
      <Search className="size-4" />
      <span className="flex-1 text-left">{placeholder}</span>
      {shortcut ? <kbd className="font-sans text-xs">{shortcut}</kbd> : null}
    </button>
  );
}
