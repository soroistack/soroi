import type { ReactNode } from "react";
import type { Unlocked } from "~/features/keys/keys-store";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { LockKeyhole } from "lucide-react";
import { RecoverForm } from "~/features/keys/components/RecoverForm";
import { SetupForm } from "~/features/keys/components/SetupForm";
import { UnlockForm } from "~/features/keys/components/UnlockForm";
import { useUnlocked } from "~/features/keys/keys-store";
import { useTRPC } from "~/platform/trpc-client";
import { useIsClient } from "~/ui/use-is-client";

// Renders its children only with unlocked keys. Keys exist only in the browser,
// so the server renders a quiet placeholder.
export function VaultGate({
  children,
}: {
  children: (unlocked: Unlocked) => ReactNode;
}) {
  const trpc = useTRPC();
  const { session } = useRouteContext({ from: "/_app" });
  const { data: account } = useSuspenseQuery(
    trpc.e2e.account.get.queryOptions(),
  );
  const unlocked = useUnlocked();
  const isClient = useIsClient();
  const [recovering, setRecovering] = useState(false);

  if (unlocked && unlocked.accountId === session.user.id) {
    return <>{children(unlocked)}</>;
  }
  return (
    <div className="bg-surface rounded-panel mx-auto flex w-full max-w-md flex-col gap-5 p-6">
      <LockKeyhole className="text-fg-subtle size-6" />
      {!isClient ? (
        <p className="text-fg-muted text-sm">Opening your vault…</p>
      ) : !account ? (
        <SetupForm accountId={session.user.id} email={session.user.email} />
      ) : recovering ? (
        <RecoverForm
          account={account}
          email={session.user.email}
          onCancel={() => setRecovering(false)}
        />
      ) : (
        <UnlockForm account={account} onForgot={() => setRecovering(true)} />
      )}
    </div>
  );
}
