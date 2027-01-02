import { useSuspenseQuery } from "@tanstack/react-query";
import { useIsAdmin } from "~/features/session/use-is-admin";
import { SenderForm } from "~/features/settings/components/SenderForm";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyNote } from "~/ui/EmptyNote";
import { Page } from "~/ui/Page";

export function SettingsPage() {
  const trpc = useTRPC();
  const isAdmin = useIsAdmin();
  const { data: settings } = useSuspenseQuery(trpc.settings.get.queryOptions());
  return (
    <Page title="Who your mail comes from">
      {isAdmin ? (
        <SenderForm settings={settings} />
      ) : (
        <EmptyNote>Only an owner or admin can change this.</EmptyNote>
      )}
    </Page>
  );
}
