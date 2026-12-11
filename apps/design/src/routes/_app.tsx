import type { SignedInUser } from "~/features/accounts/session-guards";
import { createFileRoute } from "@tanstack/react-router";
import {
  getSignedInUser,
  signedInUserKey,
} from "~/features/accounts/session-guards";
import { Landing } from "~/features/landing/components/Landing";
import { AppShell } from "~/features/shell/components/AppShell";

// Signed-out visitors go to the Soroi Account login, except at "/": there they see the landing page.
// The shell and the pages under it render only with a user.
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location, context }) => {
    const signedIn =
      context.queryClient.getQueryData<SignedInUser>(signedInUserKey) ??
      (await getSignedInUser({
        data: {
          redirect: location.href,
          allowSignedOut: location.pathname === "/",
        },
      }));
    if (signedIn) {
      await context.queryClient.ensureQueryData({
        queryKey: signedInUserKey,
        queryFn: () => signedIn,
        staleTime: Infinity,
        gcTime: Infinity,
      });
    }
    return {
      ...(signedIn ??
        ({ user: null, workspaces: [] } as unknown as SignedInUser)),
      landing: !signedIn,
    };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { landing } = Route.useRouteContext();
  return landing ? <Landing /> : <AppShell />;
}
