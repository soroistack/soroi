import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { SocialMark } from "~/features/social/components/SocialMark";
import { useTRPC } from "~/platform/trpc-client";

export function BrandsSection() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: brands } = useSuspenseQuery(trpc.social.brands.queryOptions());
  const [name, setName] = useState("");
  const add = useMutation(
    trpc.social.addBrand.mutationOptions({
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries();
        await navigate({ to: "/brands/$brandId", params: { brandId: id } });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-medium">Brands</h2>
        <p className="text-fg-muted text-sm">
          Each brand has its own accounts and its own window with logins in
          Rove. Your personal accounts are not in it, so nothing can go out from
          them.
        </p>
      </div>
      {brands.length > 0 ? (
        <ul className="rounded-panel bg-surface flex flex-col p-1.5">
          {brands.map((brand) => (
            <li key={brand.id}>
              <Link
                to="/brands/$brandId"
                params={{ brandId: brand.id }}
                className="rounded-control hover:bg-raised flex items-center gap-3 px-4 py-3 transition-colors"
              >
                <span className="min-w-0 flex-1 truncate font-medium">
                  {brand.name}
                </span>
                {brand.accounts.length === 0 || brand.brief === "" ? (
                  <span className="text-warn text-sm">
                    {brand.accounts.length === 0
                      ? "Add an account"
                      : "Write the brief"}
                  </span>
                ) : null}
                <span className="flex gap-1.5">
                  {brand.accounts.map((account) => (
                    <SocialMark key={account.id} network={account.network} />
                  ))}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          add.mutate({ name });
        }}
      >
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Brand or app"
          aria-label="Name of the brand"
          maxLength={60}
          className={cn(inputClasses, "h-10 w-56")}
        />
        <Button type="submit" disabled={add.isPending || name.trim() === ""}>
          Add
        </Button>
      </form>
    </section>
  );
}
