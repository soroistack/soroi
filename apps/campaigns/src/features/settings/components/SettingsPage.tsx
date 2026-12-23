import { useSuspenseQuery } from "@tanstack/react-query";
import { useIsAdmin } from "~/features/session/use-is-admin";
import { SendConnection } from "~/features/settings/components/SendConnection";
import { SenderForm } from "~/features/settings/components/SenderForm";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyNote } from "~/ui/EmptyNote";
import { Page } from "~/ui/Page";

export function SettingsPage() {
  const trpc = useTRPC();
  const isAdmin = useIsAdmin();
  const { data: settings } = useSuspenseQuery(trpc.settings.get.queryOptions());
  return (
    <Page title="Settings">
      {isAdmin ? (
        <>
          <SenderForm settings={settings} />
          <SendConnection settings={settings} />
        </>
      ) : (
        <EmptyNote>
          An owner or admin of the workspace sets the sender and the connection
          to Soroi Send.
        </EmptyNote>
      )}
    </Page>
  );
}
