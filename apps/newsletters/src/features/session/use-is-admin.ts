import { useRouteContext } from "@tanstack/react-router";

export function useIsAdmin() {
  return useRouteContext({ from: "/_app" }).session.isAdmin;
}
