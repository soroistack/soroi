import type { AgentId } from "~/features/mcp/agents";
import type { Scope } from "~/features/mcp/mcp";
import { useState } from "react";
import { AGENTS, connectSteps, isCodingAgent } from "~/features/mcp/agents";
import { AgentPicker } from "~/features/mcp/components/AgentPicker";
import { ConnectSteps } from "~/features/mcp/components/ConnectSteps";
import { ScopePicker } from "~/features/mcp/components/ScopePicker";
import { DEFAULT_SERVER_NAME, serverName } from "~/features/mcp/mcp";
import { TextField } from "~/ui/TextField";

export function ConnectAgent({ url }: { url: string }) {
  const [agentId, setAgentId] = useState<AgentId>("claude-code");
  const [name, setName] = useState(DEFAULT_SERVER_NAME);
  const [scope, setScope] = useState<Scope>("user");
  const agent = AGENTS.find(({ id }) => id === agentId)!;

  return (
    <div className="flex flex-col gap-5 px-4 py-4 sm:px-5">
      <AgentPicker value={agentId} onChange={setAgentId} />
      {isCodingAgent(agentId) ? (
        <div className="flex flex-col gap-1.5">
          <TextField
            label={`Name in ${agent.name}`}
            value={name}
            maxLength={40}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
            className="max-w-xs"
          />
          <p className="text-fg-muted text-caption">
            {agentId === "claude-code"
              ? `Tools show up as mcp__${serverName(name)}__… `
              : null}
            Use another name to add Soroi twice, for example soroi-work and
            soroi-home.
          </p>
        </div>
      ) : null}
      {agentId === "claude-code" ? (
        <ScopePicker value={scope} onChange={setScope} />
      ) : null}
      <ConnectSteps steps={connectSteps(agentId, { url, name, scope })} />
      <p className="text-fg-muted text-caption">
        Steps changed?{" "}
        <a
          href={agent.docs}
          target="_blank"
          rel="noreferrer"
          className="text-accent hover:underline"
        >
          See the {agent.name} docs
        </a>
        . Any other agent that signs in with OAuth takes the same URL: {url}
      </p>
    </div>
  );
}
