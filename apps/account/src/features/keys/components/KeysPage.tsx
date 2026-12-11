import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { toast } from "sonner";
import { KeyRow } from "~/features/keys/components/KeyRow";
import { NewKeyForm } from "~/features/keys/components/NewKeyForm";
import { useTRPC } from "~/platform/trpc-client";
import { CodeBlock } from "~/ui/CodeBlock";
import { Page } from "~/ui/Page";
import { PageHeader } from "~/ui/PageHeader";
import { Section } from "~/ui/Section";

const SERVER_CODE = `import { createSoroi } from "@soroi/sdk/server"
import { errors } from "@soroi/sdk/errors"
import { email } from "@soroi/sdk/email"

export const soroi = createSoroi({
  key: process.env.SOROI_SECRET_KEY,
  use: [errors(), email({ name: "Shop" })],
})`;

const CLIENT_CODE = `import { createSoroi } from "@soroi/sdk/client"
import { errors } from "@soroi/sdk/errors"
import { analytics } from "@soroi/sdk/analytics"

export const soroi = createSoroi({
  publicKey: "pk_...",
  use: [errors(), analytics()],
})`;

export function KeysPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { session } = useRouteContext({ from: "/_app" });
  const { data } = useSuspenseQuery(trpc.keys.list.queryOptions());
  const revoke = useMutation(
    trpc.keys.revoke.mutationOptions({
      onSuccess: async () => {
        toast.success("Revoked. Apps stop accepting it within a minute.");
        await queryClient.invalidateQueries();
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <Page>
      <PageHeader
        title="Keys"
        description={`Project keys for the @soroi/sdk package in ${session.workspace?.name ?? "this workspace"}. The public key goes in browser code. The secret key stays on your server.`}
      />
      {data.canManage ? (
        <Section
          title="New key"
          description="One key per project, e.g. one website. Errors and Analytics make the project's own Errors project and site on first use."
        >
          <div className="px-4 py-4 sm:px-5">
            <NewKeyForm />
          </div>
        </Section>
      ) : null}
      <Section
        title={`${data.keys.length} ${data.keys.length === 1 ? "key" : "keys"}`}
        description={
          data.canManage ? undefined : "Owners and admins make and revoke keys."
        }
      >
        {data.keys.length > 0 ? (
          <ul className="divide-line flex flex-col divide-y">
            {data.keys.map((key) => (
              <KeyRow
                key={key.id}
                projectKey={key}
                now={data.now}
                onRevoke={data.canManage ? (id) => revoke.mutate({ id }) : null}
              />
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted px-5 py-4 text-sm">No keys yet.</p>
        )}
      </Section>
      <Section title="Use it" description="npm install @soroi/sdk">
        <div className="flex flex-col gap-3 px-4 py-4 sm:px-5">
          <CodeBlock label="server code" file="server.ts" code={SERVER_CODE} />
          <CodeBlock label="client code" file="client.ts" code={CLIENT_CODE} />
        </div>
      </Section>
    </Page>
  );
}
