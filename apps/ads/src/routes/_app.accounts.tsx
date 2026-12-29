import { createFileRoute } from "@tanstack/react-router";
import { AccountsPage } from "~/features/accounts/components/AccountsPage";

export const Route = createFileRoute("/_app/accounts")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.accounts.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.pages.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.social.profiles.queryOptions(),
      ),
    ]),
  head: () => ({ meta: [{ title: "Accounts · Soroi Ads" }] }),
  component: AccountsPage,
});
