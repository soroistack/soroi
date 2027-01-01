import { ConfirmButton, PageHeader } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { AccountsSection } from "~/features/social/components/AccountsSection";
import { BriefForm } from "~/features/social/components/BriefForm";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/brands/$brandId");

export function BrandPage() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { brandId } = route.useParams();
  const { data: brand } = useSuspenseQuery(
    trpc.social.brand.queryOptions({ brandId }),
  );
  const remove = useMutation(
    trpc.social.removeBrand.mutationOptions({
      onSuccess: async () => {
        await navigate({ to: "/settings" });
        queryClient.removeQueries(trpc.social.brand.queryFilter({ brandId }));
        await queryClient.invalidateQueries();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-6 sm:px-10 sm:py-10">
      <PageHeader
        title={brand.name}
        actions={
          <ConfirmButton
            size="sm"
            variant="ghost"
            confirmLabel="Remove it and its history"
            disabled={remove.isPending}
            onConfirm={() => remove.mutate({ brandId })}
          >
            Remove
          </ConfirmButton>
        }
      />
      <AccountsSection brand={brand} />
      <BriefForm key={brand.id} brand={brand} />
    </div>
  );
}
