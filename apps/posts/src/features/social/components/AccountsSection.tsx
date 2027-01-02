import type { SocialNetwork } from "~/features/social/network";
import type { SocialBrandData } from "~/platform/router-types";
import { useState } from "react";
import {
  Button,
  ConfirmButton,
  buttonVariants,
  cn,
  inputClasses,
} from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { SocialMark } from "~/features/social/components/SocialMark";
import {
  SOCIAL_NETWORKS,
  profileUrl,
  socialNetworkName,
} from "~/features/social/network";
import { useTRPC } from "~/platform/trpc-client";

export function AccountsSection({ brand }: { brand: SocialBrandData }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const free = SOCIAL_NETWORKS.filter(
    (id) => !brand.accounts.some((account) => account.network === id),
  );
  const [picked, setPicked] = useState<SocialNetwork>("x");
  const network = free.includes(picked) ? picked : free[0];
  const [handle, setHandle] = useState("");
  const add = useMutation(
    trpc.social.addAccount.mutationOptions({
      onSuccess: async () => {
        setHandle("");
        await queryClient.invalidateQueries();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.social.removeAccount.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-medium">Accounts</h2>
        <p className="text-fg-muted text-sm">
          Sign in to these in the Posts app, under Settings. It looks and posts
          for {brand.name} only from these accounts, and stops when another one
          is signed in.
        </p>
      </div>
      {brand.accounts.length > 0 ? (
        <ul className="rounded-panel bg-surface divide-line divide-y">
          {brand.accounts.map((account) => (
            <li key={account.id} className="flex items-center gap-3 px-5 py-3">
              <SocialMark network={account.network} />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{account.handle}</span>
                <span className="text-fg-subtle text-caption">
                  {socialNetworkName[account.network]}
                </span>
              </div>
              <a
                href={profileUrl(account.network, account.handle)}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ size: "sm", variant: "ghost" })}
              >
                Open
                <ArrowUpRight />
              </a>
              <ConfirmButton
                size="sm"
                variant="ghost"
                confirmLabel="Remove it"
                disabled={remove.isPending}
                onConfirm={() => remove.mutate({ accountId: account.id })}
              >
                Remove
              </ConfirmButton>
            </li>
          ))}
        </ul>
      ) : null}
      {network ? (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            add.mutate({ brandId: brand.id, network, handle });
          }}
        >
          <select
            value={network}
            onChange={(event) => setPicked(event.target.value as SocialNetwork)}
            aria-label="Network"
            className={cn(inputClasses, "h-10 w-40")}
          >
            {free.map((id) => (
              <option key={id} value={id}>
                {socialNetworkName[id]}
              </option>
            ))}
          </select>
          <input
            value={handle}
            onChange={(event) => setHandle(event.target.value)}
            placeholder="Account name"
            aria-label="Account name"
            maxLength={80}
            className={cn(inputClasses, "h-10 w-56")}
          />
          <Button
            type="submit"
            disabled={add.isPending || handle.trim() === ""}
          >
            Add
          </Button>
        </form>
      ) : null}
    </section>
  );
}
