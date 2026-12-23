import type { AppRouter } from "~/platform/root-router";
import { QueryClient } from "@tanstack/react-query";
import { createTRPCClient } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import {
  demoKeys,
  demoProject,
  saveKey,
  toSheetRow,
} from "~/features/landing/demo-project";

type Inputs = {
  key: { key: string };
  save: {
    message?: string;
    edits: Parameters<typeof saveKey>[1];
  };
};

// Answers the app's own queries and saves in the browser, so its editor works here without an account.
export function demoBackend() {
  let keys = demoKeys;
  let number = 33;

  function sheet() {
    return { matching: keys.length, rows: keys.map(toSheetRow) };
  }

  function detail(name: string) {
    const row = keys.find((item) => item.key === name);
    if (!row) return null;
    const { cells, stale } = toSheetRow(row);
    return { key: null, branchKey: null, cells, stale, history: row.history };
  }

  function answer(path: string, input: unknown, inPage: boolean) {
    if (path === "translations.sheet") return sheet();
    if (path === "translations.key")
      return detail((input as Inputs["key"]).key);
    const { edits, message = "" } = input as Inputs["save"];
    number += 1;
    keys = keys.map((row) => {
      const own = edits.filter((edit) => edit.key === row.key);
      return own.length > 0
        ? saveKey(row, own, number, message, inPage ? "overlay" : "web")
        : row;
    });
    return { ok: true, changeSet: { id: String(number), number } };
  }

  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  const trpcClient = createTRPCClient<AppRouter>({
    links: [
      () =>
        ({ op }) =>
          observable((observer) => {
            const data = answer(op.path, op.input, Boolean(op.context.inPage));
            observer.next({ result: { type: "data", data } });
            observer.complete();
          }),
    ],
  });
  const trpc = createTRPCOptionsProxy<AppRouter>({
    client: trpcClient,
    queryClient,
  });
  const project = demoProject.slug;
  queryClient.setQueryData(
    trpc.translations.sheet.queryKey({ project }),
    sheet(),
  );
  for (const { key } of keys)
    queryClient.setQueryData(
      trpc.translations.key.queryKey({ project, key }),
      detail(key),
    );
  return { queryClient, trpcClient };
}
