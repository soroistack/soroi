import { useRouteContext } from "@tanstack/react-router";
import { displayName } from "~/features/members/names";

// The viewer as posts and comments name them.
export function useYou() {
  const { session } = useRouteContext({ from: "/_app" });
  return {
    id: session.user.id,
    name: displayName({ name: session.user.name, email: session.user.email }),
  };
}
