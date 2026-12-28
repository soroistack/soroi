import type { AppRouter } from "~/platform/root-router";
import { QueryClient } from "@tanstack/react-query";
import { createTRPCClient } from "@trpc/client";
import { observable } from "@trpc/server/observable";

export type DemoCall = (path: string, input: unknown) => void;

// Hands the changes of the app's own components to the page, so they work without an account.
export function demoApi(onCall: DemoCall) {
  const trpcClient = createTRPCClient<AppRouter>({
    links: [
      () =>
        ({ op }) =>
          observable((observer) => {
            onCall(op.path, op.input);
            observer.next({ result: { type: "data", data: undefined } });
            observer.complete();
          }),
    ],
  });
  return { queryClient: new QueryClient(), trpcClient };
}
