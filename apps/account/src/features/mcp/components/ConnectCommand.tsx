import type { Scope } from "~/features/mcp/mcp";
import { useState } from "react";
import { ScopePicker } from "~/features/mcp/components/ScopePicker";
import {
  DEFAULT_SERVER_NAME,
  connectCommand,
  serverName,
} from "~/features/mcp/mcp";
import { CodeBlock } from "~/ui/CodeBlock";
import { TextField } from "~/ui/TextField";

export function ConnectCommand({ url }: { url: string }) {
  const [name, setName] = useState(DEFAULT_SERVER_NAME);
  const [scope, setScope] = useState<Scope>("user");

  return (
    <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
      <div className="flex flex-col gap-1.5">
        <TextField
          label="Name in Claude Code"
          value={name}
          maxLength={40}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
          className="max-w-xs"
        />
        <p className="text-fg-muted text-caption">
          Tools show up as mcp__{serverName(name)}__… Use another name to add
          Soroi twice to one Claude Code, for example soroi-work and soroi-home.
        </p>
      </div>
      <ScopePicker value={scope} onChange={setScope} />
      <CodeBlock
        code={connectCommand({ url, name, scope })}
        label="Copy command"
      />
    </div>
  );
}
