import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { DomainRow } from "~/features/domains/components/DomainRow";
import { useIsAdmin } from "~/features/session/use-is-admin";
import { useTRPC } from "~/platform/trpc-client";
import { EmptyNote } from "~/ui/EmptyNote";
import { Page } from "~/ui/Page";

export function DomainsPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const isAdmin = useIsAdmin();
  const { data: domains } = useSuspenseQuery(trpc.domains.list.queryOptions());
  const [name, setName] = useState("");
  const add = useMutation(
    trpc.domains.add.mutationOptions({
      onSuccess: async (added) => {
        await queryClient.invalidateQueries(trpc.domains.pathFilter());
        await navigate({
          to: "/domains/$domainId",
          params: { domainId: added.id },
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <Page
      title="Domains"
      description="Your apps can send from a domain once its DNS records are found."
    >
      {isAdmin ? (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            add.mutate({ name });
          }}
        >
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="your-domain.com"
            aria-label="Domain"
            required
            autoCapitalize="none"
            spellCheck={false}
            className={cn(inputClasses, "h-10 max-w-sm")}
          />
          <Button type="submit" variant="primary" loading={add.isPending}>
            Add domain
          </Button>
        </form>
      ) : null}
      {domains.length ? (
        <ul className="-mx-3 flex flex-col">
          {domains.map((item) => (
            <DomainRow key={item.id} item={item} />
          ))}
        </ul>
      ) : (
        <EmptyNote>
          {isAdmin
            ? "No domains yet."
            : "No domains yet. An owner or admin of the workspace can add one."}
        </EmptyNote>
      )}
    </Page>
  );
}
