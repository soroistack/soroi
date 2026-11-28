import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { SiteFields } from "~/features/sites/components/SiteFields";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { formText } from "~/ui/form-text";
import { FormError } from "~/ui/FormError";
import { panel } from "~/ui/panel";

export function NewSiteForm() {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const create = useMutation(
    trpc.sites.create.mutationOptions({
      onSuccess: async (site) => {
        await queryClient.invalidateQueries(trpc.stats.overview.pathFilter());
        await router.navigate({ href: `/sites/${site.id}/settings` });
      },
    }),
  );
  return (
    <div className="mx-auto flex max-w-lg flex-col gap-6 pt-2 sm:pt-8">
      <div className="flex flex-col gap-1.5">
        <h1 className="font-display text-title font-medium tracking-tight">
          Add an app
        </h1>
        <p className="text-fg-muted text-sm">
          You get one script tag for it next. No cookies, so it needs no consent
          banner.
        </p>
      </div>
      <form
        className={`${panel} flex flex-col gap-5 p-5 sm:p-6`}
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          create.mutate({
            name: formText(form, "name"),
            domain: formText(form, "domain"),
            tag: formText(form, "tag"),
          });
        }}
      >
        <SiteFields />
        <FormError message={create.error?.message ?? ""} />
        <Button variant="primary" disabled={create.isPending}>
          Add app
        </Button>
      </form>
    </div>
  );
}
