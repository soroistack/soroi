import { useState } from "react";
import { ConfirmDialog } from "@soroi/ui";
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
  const [confirming, setConfirming] = useState(false);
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
        onClick={() => setConfirming(true)}
      >
        Delete {name}
      </Button>
      {confirming && (
        <ConfirmDialog
          title={`Delete ${name} and all its visits?`}
          confirmLabel="Delete app"
          onConfirm={() => remove.mutate({ siteId })}
          onClose={() => setConfirming(false)}
        >
          This cannot be undone.
        </ConfirmDialog>
      )}
    </section>
  );
}
