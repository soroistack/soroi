import { buttonVariants } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { VaultItems } from "~/features/items/components/VaultItems";
import { VaultGate } from "~/features/keys/components/VaultGate";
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
  return (
    <VaultGate>
      {(unlocked) =>
        // A project from before end-to-end encryption moves right after unlock (MoveServerSealed).
        people.project.keyVersion === null ? (
          <p className="bg-surface rounded-panel text-fg-muted px-6 py-16 text-center">
            Encrypting this project…
          </p>
        ) : (
          <VaultItems vaultId={projectId} unlocked={unlocked} />
        )
      }
    </VaultGate>
  );
}
