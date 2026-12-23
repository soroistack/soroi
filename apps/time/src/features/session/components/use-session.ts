import { useRouteContext } from "@tanstack/react-router";

export function useSession() {
  return useRouteContext({ from: "/_app" }).session;
}
