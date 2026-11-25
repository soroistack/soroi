import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { CodeBlock } from "~/ui/CodeBlock";
import { Field } from "~/ui/Field";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { panel } from "~/ui/panel";
import { SectionHeader } from "~/ui/SectionHeader";
import { TextInput } from "~/ui/TextInput";

export function ConnectClaudeSection({ mcpUrl }: { mcpUrl: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const create = useMutation(
    trpc.accessTokens.create.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries(trpc.accessTokens.pathFilter()),
    }),
  );
  const token = create.data?.token;
  const command = `claude mcp add --transport http --scope user glance ${mcpUrl} --header "Authorization: Bearer ${token ?? "glc_YOUR_TOKEN"}"`;
  const json = JSON.stringify(
    {
      mcpServers: {
        glance: {
          type: "http",
          url: mcpUrl,
          headers: { Authorization: `Bearer ${token ?? "glc_YOUR_TOKEN"}` },
        },
      },
    },
    null,
    2,
  );

  return (
    <section className={`${panel} p-5 sm:p-6`}>
      <SectionHeader
        title="Connect Claude"
        description="Claude links your apps to Glance and adds the script tag for you. It also answers questions about your traffic."
      />
      <ol className="flex flex-col gap-6">
        <li className="flex flex-col gap-3">
          <p className="text-sm font-medium">1. Make a token</p>
          {token ? (
            <p className="rounded-control border-rise/35 bg-rise/10 text-rise border px-3 py-2.5 text-sm">
              Token made. It is in the command below and is shown only once.
            </p>
          ) : (
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                create.mutate({
                  name: formText(new FormData(e.currentTarget), "name"),
                });
              }}
            >
              <div className="min-w-0 flex-1">
                <Field label="Name">
                  <TextInput
                    name="name"
                    defaultValue="Claude Code"
                    autoComplete="off"
                    required
                  />
                </Field>
              </div>
              <Button variant="primary" disabled={create.isPending}>
                Make token
              </Button>
            </form>
          )}
          <FormError message={create.error?.message ?? ""} />
        </li>
        <li className="flex flex-col gap-3">
          <p className="text-sm font-medium">2. Add Glance to Claude Code</p>
          <CodeBlock code={command} label="Copy command" />
          <details className="text-fg-muted text-sm">
            <summary className="hover:text-fg cursor-pointer">
              Other MCP clients (JSON config)
            </summary>
            <div className="mt-3">
              <CodeBlock code={json} label="Copy config" />
            </div>
          </details>
        </li>
        <li className="flex flex-col gap-2">
          <p className="text-sm font-medium">3. Ask Claude</p>
          <ul className="text-fg-muted flex flex-col gap-1.5 text-sm">
            <li>“Add Glance analytics to this app. It runs on shop.ee.”</li>
            <li>“Link all my apps under ~/Code to Glance and tag them.”</li>
            <li>
              “Which of my apps grew this week, and where did the visitors come
              from?”
            </li>
          </ul>
        </li>
      </ol>
    </section>
  );
}
