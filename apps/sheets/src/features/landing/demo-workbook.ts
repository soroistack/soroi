import type { DemoBook } from "~/features/landing/demo-budget";
import type { AppRouter } from "~/platform/root-router";
import { QueryClient } from "@tanstack/react-query";
import { createTRPCClient } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";

// Answers the app's own queries and changes in the browser, so the real grid works here without
// an account. The grid updates its cache first, and that cache is the only store.
export function demoBackend(book: DemoBook) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  const trpcClient = createTRPCClient<AppRouter>({
    links: [
      () =>
        ({ op }) =>
          observable((observer) => {
            observer.next({
              result: {
                type: "data",
                data:
                  op.path === "workbooks.get"
                    ? queryClient.getQueryData(bookKey)
                    : null,
              },
            });
            observer.complete();
          }),
    ],
  });
  const trpc = createTRPCOptionsProxy<AppRouter>({
    client: trpcClient,
    queryClient,
  });
  const bookKey = trpc.workbooks.get.queryKey({ workbookId: book.id });
  queryClient.setQueryData(bookKey, book);
  return { queryClient, trpcClient };
}
