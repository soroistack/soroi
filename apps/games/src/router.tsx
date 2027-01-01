import { createRouter } from "@tanstack/react-router";
import { ErrorPage } from "~/features/shell/components/ErrorPage";
import { NotFound } from "~/features/shell/components/NotFound";

import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createRouter({
    routeTree,
    defaultPreload: "intent",
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: ErrorPage,
    scrollRestoration: true,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
