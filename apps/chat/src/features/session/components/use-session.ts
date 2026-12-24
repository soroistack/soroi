import type { SessionData } from "~/features/session/functions";
import { useRouteContext } from "@tanstack/react-router";

/** The signed-in person. The workspace pages and the personal pages each put it in their route context. */
export function useSession() {
  const { session } = useRouteContext({ strict: false });
  return session as SessionData;
}
