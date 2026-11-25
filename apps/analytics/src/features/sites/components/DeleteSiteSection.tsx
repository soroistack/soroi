import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { panel } from "~/ui/panel";
import { SectionHeader } from "~/ui/SectionHeader";

export function DeleteSiteSection({
  siteId,
  name,
}: {
  siteId: string;
  name: string;
}) {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const remove = useMutation(
    trpc.sites.delete.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(trpc.stats.overview.pathFilter());
        await router.navigate({ to: "/" });
      },
    }),
  );
  return (
    <section className={`${panel} border-danger/30 p-5 sm:p-6`}>
      <SectionHeader
        title="Delete app"
        description="This deletes the app, and all its visits. It cannot be undone."
      />
      <FormError message={remove.error?.message ?? ""} />
      <Button
        variant="danger"
        disabled={remove.isPending}
        onClick={() => {
          if (window.confirm(`Delete ${name} and all its visits?`)) {
            remove.mutate({ siteId });
          }
        }}
      >
        Delete {name}
      </Button>
    </section>
  );
}
