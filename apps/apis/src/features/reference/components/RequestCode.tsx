import type { Outline } from "~/features/api-doc/outline";
import type { CallEndpoint, CallOptions } from "~/features/reference/curl";
import { useState } from "react";
import { curlFor } from "~/features/reference/curl";
import { CodeBlock } from "~/ui/CodeBlock";

export function RequestCode({
  endpoint,
  outline,
  call,
}: {
  endpoint: CallEndpoint;
  outline: Pick<Outline, "servers" | "headers">;
  call?: Omit<CallOptions, "server" | "headers">;
}) {
  const { servers, headers } = outline;
  const [server, setServer] = useState(servers[0]?.url);
  return (
    <CodeBlock
      title={
        servers.length > 1 ? (
          <select
            aria-label="Server"
            value={server}
            onChange={(event) => setServer(event.target.value)}
            className="text-fg-muted hover:text-fg -ml-1 h-8 max-w-60 cursor-pointer truncate bg-transparent text-sm transition-colors duration-150"
          >
            {servers.map((item) => (
              <option key={item.url} value={item.url}>
                {item.name ?? item.url}
              </option>
            ))}
          </select>
        ) : (
          "Request"
        )
      }
      value={curlFor(endpoint, { ...call, server, headers })}
    />
  );
}
