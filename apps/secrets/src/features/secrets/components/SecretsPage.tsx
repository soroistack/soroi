import { buttonVariants } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { MoveToE2eBanner } from "~/features/items/components/MoveToE2eBanner";
import { VaultItems } from "~/features/items/components/VaultItems";
import { VaultGate } from "~/features/keys/components/VaultGate";
import { SecretList } from "~/features/secrets/components/SecretList";
import { useTRPC } from "~/platform/trpc-client";

export function SecretsPage() {
  const trpc = useTRPC();
  const { projectId } = useParams({ from: "/_app/p/$projectId/" });
  const { data: people } = useSuspenseQuery(
    trpc.access.people.queryOptions({ projectId }),
  );

  if (!people.hasAccess) {
    return (
      <div className="rounded-panel bg-surface text-fg-muted flex flex-col items-start gap-3 p-6">
        <p>
          You manage who has access to this project, but you have no access
          yourself. Grant it to yourself on the Access tab. The grant is logged.
        </p>
        <Link
          to="/p/$projectId/access"
          params={{ projectId }}
          className={buttonVariants({ variant: "secondary" })}
        >
          Open Access
        </Link>
      </div>
    );
  }
  // Projects from before end-to-end encryption keep the server-sealed list until they move.
  if (people.project.keyVersion === null) {
    return (
      <div className="flex flex-col gap-6">
        {people.canEdit ? <MoveToE2eBanner projectId={projectId} /> : null}
        <SecretList projectId={projectId} />
      </div>
    );
  }
  return (
    <VaultGate>
      {(unlocked) => <VaultItems vaultId={projectId} unlocked={unlocked} />}
    </VaultGate>
  );
}
