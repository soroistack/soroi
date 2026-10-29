import { createFileRoute } from "@tanstack/react-router";
import { SignUpPanel } from "~/features/accounts/components/SignUpPanel";
import {
  getSignInMethods,
  redirectSignedIn,
} from "~/features/accounts/session-guards";

export const Route = createFileRoute("/sign-up")({
  staticData: { shell: false },
  head: () => ({ meta: [{ title: "Create account · Orbit" }] }),
  beforeLoad: async () => {
    await redirectSignedIn({ data: {} });
  },
  loader: () => getSignInMethods(),
  component: RouteComponent,
});

function RouteComponent() {
  return <SignUpPanel methods={Route.useLoaderData()} />;
}
