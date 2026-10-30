import { createFileRoute } from "@tanstack/react-router";
import {
  redirectSearchSchema,
  safeRedirectPath,
} from "~/features/accounts/accounts";
import { SignUpPanel } from "~/features/accounts/components/SignUpPanel";
import {
  getSignInMethods,
  redirectSignedIn,
} from "~/features/accounts/session-guards";

export const Route = createFileRoute("/sign-up")({
  staticData: { shell: false },
  validateSearch: redirectSearchSchema,
  head: () => ({ meta: [{ title: "Create account · Orbit" }] }),
  beforeLoad: async ({ search }) => {
    await redirectSignedIn({ data: { redirect: search.redirect } });
  },
  loader: () => getSignInMethods(),
  component: RouteComponent,
});

function RouteComponent() {
  const { redirect } = Route.useSearch();
  return (
    <SignUpPanel
      methods={Route.useLoaderData()}
      redirect={safeRedirectPath(redirect)}
    />
  );
}
