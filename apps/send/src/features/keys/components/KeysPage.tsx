import { useState } from "react";
import { Button } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { AgentSection } from "~/features/keys/components/AgentSection";
import { KeyRow } from "~/features/keys/components/KeyRow";
import { NewKeyDialog } from "~/features/keys/components/NewKeyDialog";
import { SetupCode } from "~/features/keys/components/SetupCode";
import { useIsAdmin } from "~/features/session/use-is-admin";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyNote } from "~/ui/EmptyNote";
import { Page } from "~/ui/Page";
import { Section } from "~/ui/Section";

export function KeysPage() {
  const trpc = useTRPC();
  const isAdmin = useIsAdmin();
  const { data: keys } = useSuspenseQuery(trpc.keys.list.queryOptions());
  const [adding, setAdding] = useState(false);

  return (
    <Page
      title="API keys"
      description="Give every app its own key. Keep keys on the server, never in a browser."
      actions={
        isAdmin ? (
          <Button variant="primary" onClick={() => setAdding(true)}>
            New key
          </Button>
        ) : null
      }
    >
      {keys.length ? (
        <ul className="flex flex-col gap-1">
          {keys.map((item) => (
            <KeyRow key={item.id} item={item} />
          ))}
        </ul>
      ) : (
        <EmptyNote>No keys yet.</EmptyNote>
      )}
      <Section
        title="Switch an app from Resend"
        text="The API takes the same requests as Resend, so only the address and the key change."
      >
        <SetupCode />
      </Section>
      <AgentSection />
      {adding ? <NewKeyDialog onClose={() => setAdding(false)} /> : null}
    </Page>
  );
}
