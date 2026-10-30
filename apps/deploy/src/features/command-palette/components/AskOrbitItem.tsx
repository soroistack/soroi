import { Command } from "cmdk";
import { Sparkles } from "lucide-react";
import { Kbd } from "~/ui/Kbd";

interface AskOrbitItemProps {
  query: string;
  groupClassName: string;
  onAsk: () => void;
}

// Always listed while the search has text, so any question can go to the assistant.
export function AskOrbitItem({
  query,
  groupClassName,
  onAsk,
}: AskOrbitItemProps) {
  const question = query.trim();
  if (!question) return null;
  return (
    <Command.Group heading="Ask Orbit" className={groupClassName} forceMount>
      <Command.Item
        value={`ask-orbit:${question}`}
        forceMount
        onSelect={onAsk}
        className="group rounded-control text-fg-muted data-[selected=true]:bg-raised data-[selected=true]:text-fg flex h-11 cursor-pointer items-center gap-3 px-3 text-sm transition-colors duration-100"
      >
        <Sparkles className="text-plasma size-4 shrink-0" />
        <span className="flex-1 truncate">
          Ask Orbit: <span className="text-fg">“{question}”</span>
        </span>
        <Kbd>Tab</Kbd>
      </Command.Item>
    </Command.Group>
  );
}
