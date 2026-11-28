import type { Site } from "~/features/sites/server/service";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { SiteFields } from "~/features/sites/components/SiteFields";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { panel } from "~/ui/panel";
import { SectionHeader } from "~/ui/SectionHeader";

export function SiteDetailsSection({ site }: { site: Site }) {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const update = useMutation(
    trpc.sites.update.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(trpc.sites.pathFilter());
        await queryClient.invalidateQueries(trpc.stats.pathFilter());
        await router.navigate({ href: `/sites/${site.id}` });
      },
    }),
  );
  return (
    <section className={`${panel} p-5 sm:p-6`}>
      <SectionHeader title="Details" />
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          update.mutate({
            siteId: site.id,
            name: formText(form, "name"),
            domain: formText(form, "domain"),
            tag: formText(form, "tag"),
          });
        }}
      >
        <SiteFields defaults={site} />
        <FormError message={update.error?.message ?? ""} />
        <Button variant="primary" className="w-fit" disabled={update.isPending}>
          Save details
        </Button>
      </form>
    </section>
  );
}
