import type { AgentId } from "~/features/mcp/agents";
import { AGENT_GROUPS } from "~/features/mcp/agents";
import { cn } from "~/ui/class-names";

export function AgentPicker({
  value,
  onChange,
}: {
  value: AgentId;
  onChange: (id: AgentId) => void;
}) {
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-4">
      {AGENT_GROUPS.map((group) => (
        <fieldset key={group.label}>
          <legend className="mb-1.5 text-sm font-medium">{group.label}</legend>
          <div className="flex flex-wrap gap-1.5">
            {group.agents.map((agent) => (
              <label
                key={agent.id}
                className={cn(
                  "rounded-control flex h-9 cursor-pointer items-center px-3 text-sm font-medium transition-colors select-none",
                  "has-focus-visible:ring-accent/60 has-focus-visible:ring-2",
                  value === agent.id
                    ? "bg-accent text-accent-ink"
                    : "bg-raised/50 text-fg hover:bg-raised",
                )}
              >
                <input
                  type="radio"
                  name="agent"
                  value={agent.id}
                  checked={value === agent.id}
                  onChange={() => onChange(agent.id)}
                  className="sr-only"
                />
                {agent.name}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
