import { ConfirmButton, buttonVariants } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { ConnectButtons } from "~/features/accounts/components/ConnectButtons";
import { managerName, managerUrl } from "~/features/accounts/manager-url";
import { PlatformMark } from "~/features/platforms/components/PlatformMark";
import { PLATFORMS, platformName } from "~/features/platforms/platform";
import { useTRPC } from "~/platform/trpc-client";

export function AccountsSection() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.accounts.list.queryOptions());
  const disconnect = useMutation(
    trpc.accounts.disconnect.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
      onError: (error) => toast.error(error.message),
    }),
  );
  const missing = PLATFORMS.filter(
    (platform) => !data.some((account) => account.platform === platform),
  );
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-medium">Ad accounts</h2>
        <p className="text-fg-muted text-sm">
          Targeting, keywords and billing stay in each platform's own manager.
        </p>
      </div>
      {data.length > 0 ? (
        <ul className="rounded-panel bg-surface divide-line divide-y">
          {data.map((account) => (
            <li key={account.id} className="flex items-center gap-3 px-5 py-3">
              <PlatformMark platform={account.platform} />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{account.name}</span>
                <span className="text-fg-subtle text-caption">
                  {platformName[account.platform]} · {account.externalId} ·{" "}
                  {account.currency}
                  {account.demo ? " · demo with made-up numbers" : ""}
                </span>
              </div>
              <a
                href={managerUrl(account)}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ size: "sm", variant: "ghost" })}
              >
                {managerName[account.platform]}
                <ArrowUpRight />
              </a>
              <ConfirmButton
                size="sm"
                variant="ghost"
                confirmLabel="Disconnect it"
                disabled={disconnect.isPending}
                onConfirm={() => disconnect.mutate({ accountId: account.id })}
              >
                Disconnect
              </ConfirmButton>
            </li>
          ))}
        </ul>
      ) : null}
      {missing.length > 0 ? <ConnectButtons only={missing} /> : null}
    </section>
  );
}
