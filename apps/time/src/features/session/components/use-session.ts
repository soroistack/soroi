import type { SessionData } from "~/features/session/functions";
import { createContext, useContext } from "react";
import { useRouteContext } from "@tanstack/react-router";

// The demos on the landing page have a session of their own.
export const SessionContext = createContext<SessionData | null>(null);

export function useSession() {
  const { session } = useRouteContext({ from: "/_app" });
  return useContext(SessionContext) ?? session;
}
