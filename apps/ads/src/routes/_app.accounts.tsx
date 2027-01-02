import { createFileRoute } from "@tanstack/react-router";
import { AccountsPage } from "~/features/accounts/components/AccountsPage";
import { googleSearch } from "~/features/accounts/google-search";

export const Route = createFileRoute("/_app/accounts")({
  validateSearch: googleSearch,
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.accounts.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.pages.list.queryOptions(),
      ),
    ]),
  head: () => ({ meta: [{ title: "Accounts · Soroi Ads" }] }),
  component: AccountsPage,
});
