import { buttonVariants, ConfirmButton } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { SettingsSection } from "~/features/mailbox/components/SettingsSection";
import { GOOGLE_RESULTS } from "~/features/mailbox/google-results";
import { useTRPC } from "~/platform/trpc-client";

export function SendingSection() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { google: result } = useSearch({ from: "/_app/settings" });
  const { data: setup } = useSuspenseQuery(trpc.mailbox.setup.queryOptions());
  const disconnect = useMutation(
    trpc.mailbox.disconnectGoogle.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries(trpc.mailbox.setup.pathFilter()),
    }),
  );
  const { google } = setup;
  const working = google && !google.lost;
  return (
    <SettingsSection
      title="Sending"
      text="Mail goes out through your own Gmail, from your own address, and shows in Sent there. Soroi Mail can only send. Google gives it no way to read your Gmail."
    >
      {result ? (
        <p
          role="status"
          className="bg-raised/60 rounded-control px-4 py-3 text-sm"
        >
          {GOOGLE_RESULTS[result]}
        </p>
      ) : null}
      {google ? (
        <p className="text-sm">
          {google.lost ? (
            <>
              Google no longer lets Soroi Mail send as{" "}
              <span className="font-medium">{google.email}</span>. Connect it
              again.
            </>
          ) : (
            <>
              You send as <span className="font-medium">{google.email}</span>.
            </>
          )}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {working ? null : setup.googleReady ? (
          <a
            href="/api/google/connect"
            className={buttonVariants({ variant: "primary" })}
          >
            Connect Gmail
          </a>
        ) : (
          <p className="text-fg-muted text-sm">
            This server has no Google client yet, so nobody can connect Gmail.
          </p>
        )}
        {google ? (
          <ConfirmButton
            confirmLabel="Disconnect"
            variant="ghost"
            loading={disconnect.isPending}
            onConfirm={() => disconnect.mutate()}
          >
            Disconnect
          </ConfirmButton>
        ) : null}
      </div>
    </SettingsSection>
  );
}
