import { useState } from "react";
import { Button, PageHeader, TextField } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { AGENT_PROMPT } from "~/features/posts/post-request";
import { getBaseUrl } from "~/platform/base-url";
import { useTRPC } from "~/platform/trpc-client";
import { CodeBlock } from "~/ui/CodeBlock";

export function ConnectPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: tokens } = useSuspenseQuery(trpc.apiTokens.list.queryOptions());
  const [name, setName] = useState("Claude Code");
  const [created, setCreated] = useState<string | null>(null);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.apiTokens.list.queryKey() });
  const create = useMutation(
    trpc.apiTokens.create.mutationOptions({
      onSuccess: async (result) => {
        setCreated(result.token);
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const revoke = useMutation(
    trpc.apiTokens.revoke.mutationOptions({ onSuccess: refresh }),
  );
  const url = `${getBaseUrl()}/mcp`;
  const token = created ?? "smkt_…";

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-10 sm:px-8">
      <PageHeader
        title="Connect AI"
        description="Marketing has no AI of its own. Your AI client does the design and copy work over MCP: the requests your team makes in the app, and new posts. A token acts as you in this workspace."
      />

      <section className="rounded-panel border-line bg-surface flex flex-col gap-4 border p-6">
        <h2 className="text-sm font-semibold">1. Make a token</h2>
        <form
          className="flex items-end gap-2"
          action={() => create.mutate({ name })}
        >
          <TextField
            label="Name"
            className="flex-1"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
          <Button type="submit" variant="primary" loading={create.isPending}>
            Make token
          </Button>
        </form>
        {created ? (
          <p className="text-fg-muted text-caption">
            Copy the commands below now. Marketing shows the token only once.
          </p>
        ) : null}
      </section>

      <section className="rounded-panel border-line bg-surface flex flex-col gap-4 border p-6">
        <h2 className="text-sm font-semibold">
          2. Add Marketing to your AI client
        </h2>
        <p className="text-fg-muted text-caption">Claude Code</p>
        <CodeBlock
          label="Copy command"
          code={`claude mcp add --transport http soroi-marketing ${url} --header "Authorization: Bearer ${token}"`}
        />
        <p className="text-fg-muted text-caption">
          Cursor, Windsurf and other clients with an mcp.json
        </p>
        <CodeBlock
          label="Copy config"
          code={JSON.stringify(
            {
              mcpServers: {
                "soroi-marketing": {
                  url,
                  headers: { Authorization: `Bearer ${token}` },
                },
              },
            },
            null,
            2,
          )}
        />
        <p className="text-fg-muted text-caption">
          Then ask: “{AGENT_PROMPT}” Or start a post yourself: “Read our README
          and make a Soroi Marketing post for the 2.0 launch.”
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Your tokens</h2>
        {tokens.length === 0 ? (
          <p className="text-fg-muted text-sm">No tokens yet.</p>
        ) : (
          <ul className="divide-line border-line rounded-panel bg-surface divide-y border">
            {tokens.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm"
              >
                <span className="font-medium">{item.name}</span>
                <span className="text-fg-subtle font-mono text-xs">
                  {item.prefix}…
                </span>
                <span className="text-fg-subtle text-caption ml-auto">
                  {item.lastUsedAt
                    ? `Used ${item.lastUsedAt.toLocaleDateString()}`
                    : "Not used yet"}
                </span>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => revoke.mutate({ tokenId: item.id })}
                >
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
