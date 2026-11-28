import type { LucideIcon } from "lucide-react";
import type { PaletteCommand } from "~/features/command-palette/commands";
import { Command } from "cmdk";
import { CornerDownLeft } from "lucide-react";

interface CommandPaletteItemProps {
  value: string;
  command: PaletteCommand;
  iconOverride?: LucideIcon;
  onSelect: () => void;
}

export function CommandPaletteItem({
  value,
  command,
  iconOverride,
  onSelect,
}: CommandPaletteItemProps) {
  const Icon = iconOverride ?? command.icon;

  return (
    <Command.Item
      value={value}
      keywords={[command.label, ...command.keywords]}
      onSelect={onSelect}
      className="group rounded-control text-fg-muted data-[selected=true]:bg-raised data-[selected=true]:text-fg flex h-11 cursor-pointer items-center gap-3 px-3 text-sm transition-colors duration-100"
    >
      <Icon className="text-fg-subtle group-data-[selected=true]:text-ion size-4 shrink-0 transition-colors" />
      <span className="flex-1 truncate">{command.label}</span>
      <span className="text-fg-subtle hidden font-mono text-xs group-data-[selected=true]:inline">
        {command.detail ?? command.to}
      </span>
      <CornerDownLeft className="text-fg-subtle size-3.5 opacity-0 transition-opacity group-data-[selected=true]:opacity-100" />
    </Command.Item>
  );
}
