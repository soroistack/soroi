import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { getBaseUrl } from "~/platform/base-url";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { CodeBlock } from "~/ui/CodeBlock";
import { Field } from "~/ui/Field";
import { formatTime } from "~/ui/format-time";
import { Input } from "~/ui/Input";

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
  const token = created ?? "kata_…";

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-10 sm:px-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-title font-semibold tracking-tight">Connect AI</h1>
        <p className="text-fg-muted max-w-prose text-sm">
          Kata speaks MCP. Any AI client that supports MCP over HTTP can read
          and change your designs, under your design rules. A token acts as you
          in every project.
        </p>
      </div>

      <section className="rounded-panel border-line bg-surface flex flex-col gap-4 border p-6">
        <h2 className="text-fg text-sm font-semibold">1. Make a token</h2>
        <form
          className="flex items-end gap-2"
          action={() => create.mutate({ name, canWrite: true })}
        >
          <Field label="Name" htmlFor="token-name" className="flex-1">
            <Input
              id="token-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </Field>
          <Button type="submit" variant="primary" loading={create.isPending}>
            Make token
          </Button>
        </form>
        {created ? (
          <p className="text-fg-muted text-caption">
            Copy the commands below now. Kata shows the token only once.
          </p>
        ) : null}
      </section>

      <section className="rounded-panel border-line bg-surface flex flex-col gap-4 border p-6">
        <h2 className="text-fg text-sm font-semibold">
          2. Add Kata to your AI client
        </h2>
        <p className="text-fg-muted text-caption">Claude Code</p>
        <CodeBlock
          label="Copy command"
          code={`claude mcp add --transport http kata ${url} --header "Authorization: Bearer ${token}"`}
        />
        <p className="text-fg-muted text-caption">
          Cursor, Windsurf and other clients with an mcp.json
        </p>
        <CodeBlock
          label="Copy config"
          code={JSON.stringify(
            {
              mcpServers: {
                kata: { url, headers: { Authorization: `Bearer ${token}` } },
              },
            },
            null,
            2,
          )}
        />
        <p className="text-fg-muted text-caption">
          Then ask, for example: “Design the checkout screen for the bakery
          project in Kata. Read the design rules first.”
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-fg text-sm font-semibold">Your tokens</h2>
        {tokens.length === 0 ? (
          <p className="text-fg-muted text-sm">No tokens yet.</p>
        ) : (
          <ul className="divide-line border-line rounded-panel bg-surface divide-y border">
            {tokens.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm"
              >
                <span className="text-fg font-medium">{item.name}</span>
                <span className="text-fg-subtle font-mono text-xs">
                  {item.prefix}…
                </span>
                <span className="text-fg-subtle text-caption ml-auto">
                  {item.lastUsedAt
                    ? `Used ${formatTime(item.lastUsedAt)}`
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
    </main>
  );
}
