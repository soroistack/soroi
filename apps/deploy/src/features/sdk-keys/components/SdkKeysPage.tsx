import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { NewSdkKeyForm } from "~/features/sdk-keys/components/NewSdkKeyForm";
import { SdkKeyRow } from "~/features/sdk-keys/components/SdkKeyRow";
import {
  SDK_CLIENT_CODE,
  SDK_FEEDBACK_CODE,
  SDK_SERVER_CODE,
} from "~/features/sdk-keys/sdk-keys";
import { useTRPC } from "~/platform/trpc-client";
import { CommandSnippet } from "~/ui/CommandSnippet";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

export function SdkKeysPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.sdkKeys.list.queryOptions());
  const revoke = useMutation(
    trpc.sdkKeys.revoke.mutationOptions({
      onSuccess: async () => {
        toast.success("Revoked. Apps stop accepting it within a minute.");
        await queryClient.invalidateQueries({
          queryKey: trpc.sdkKeys.list.queryKey(),
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="SDK keys"
        description={`Project keys for the @soroi/sdk package in ${data.workspaceName}. The public key goes in browser code. The secret key stays on your server.`}
        meta={`${data.keys.length} ${data.keys.length === 1 ? "key" : "keys"}`}
      />
      {data.canManage ? (
        <GlassPanel className="flex flex-col gap-3 p-4 sm:p-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-fg text-base font-medium">New key</h2>
            <p className="text-fg-muted text-sm">
              One key per project, e.g. one website. Errors and Analytics make
              the project&apos;s own Monitor project and site on first use.
            </p>
          </div>
          <NewSdkKeyForm />
        </GlassPanel>
      ) : (
        <p className="text-fg-muted text-sm">
          Owners and admins make and revoke keys.
        </p>
      )}
      <GlassPanel>
        {data.keys.length > 0 ? (
          <ul className="divide-line flex flex-col divide-y">
            {data.keys.map((key) => (
              <SdkKeyRow
                key={key.id}
                sdkKey={key}
                onRevoke={
                  data.canManage ? (id) => revoke.mutateAsync({ id }) : null
                }
              />
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted px-5 py-4 text-sm">No keys yet.</p>
        )}
      </GlassPanel>
      <GlassPanel className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-fg text-base font-medium">Use it</h2>
          <p className="text-fg-muted font-mono text-sm">
            npm install @soroi/sdk
          </p>
        </div>
        <CommandSnippet
          label="Server code (server.ts)"
          code={SDK_SERVER_CODE}
        />
        <CommandSnippet
          label="Client code (client.ts)"
          code={SDK_CLIENT_CODE}
        />
        <CommandSnippet
          label="Feedback form in your app"
          code={SDK_FEEDBACK_CODE}
        />
        <p className="text-fg-muted text-sm">
          The kind is bug or idea. Each message makes an issue in Triage in
          Soroi Issues.
        </p>
      </GlassPanel>
    </div>
  );
}
