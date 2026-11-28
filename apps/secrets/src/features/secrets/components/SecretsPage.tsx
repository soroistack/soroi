import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { SecretList } from "~/features/secrets/components/SecretList";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";

export function SecretsPage() {
  const trpc = useTRPC();
  const { projectId } = useParams({ from: "/_app/p/$projectId/" });
  const { data: people } = useSuspenseQuery(
    trpc.access.people.queryOptions({ projectId }),
  );

  if (!people.hasAccess) {
    return (
      <div className="rounded-panel border-line text-fg-muted flex flex-col items-start gap-3 border border-dashed p-6">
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
  return <SecretList projectId={projectId} />;
}
