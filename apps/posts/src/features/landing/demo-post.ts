import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";
import { QueryClient } from "@tanstack/react-query";
import { createTRPCClient } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import {
  BRAND,
  bunCopies,
  bunRound,
  pagarTamm,
} from "~/features/landing/demo-posts";

type Post = inferRouterOutputs<AppRouter>["posts"]["get"];
type Input = inferRouterInputs<AppRouter>["posts"];

export const POST_ID = "cream-buns";
const MADE = new Date("2027-02-01T08:20:00Z");

const bunPost: Post = {
  post: {
    id: POST_ID,
    workspaceId: "",
    createdBy: "",
    title: "Cream buns",
    brand: BRAND,
    brief: "",
    link: "https://pagartamm.example/buns",
    languageId: pagarTamm.id,
    pickedDesignId: "0",
    pickedCopyId: "0",
    createdAt: MADE,
    updatedAt: MADE,
  },
  language: pagarTamm,
  designs: bunRound.map((spec, i) => ({
    id: String(i),
    round: 1,
    spec,
    parentId: null,
    instruction: null,
    createdAt: MADE,
  })),
  copies: bunCopies.map((copy, i) => ({
    ...copy,
    id: String(i),
    createdAt: MADE,
  })),
};

// Answers the app's queries and changes for one post in the browser, so its real parts work
// here without an account. The query cache is the only store.
export function demoBackend() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  const trpcClient = createTRPCClient<AppRouter>({
    links: [
      () =>
        ({ op }) =>
          observable((observer) => {
            observer.next({
              result: { type: "data", data: answer(op.path, op.input) },
            });
            observer.complete();
          }),
    ],
  });
  const trpc = createTRPCOptionsProxy<AppRouter>({
    client: trpcClient,
    queryClient,
  });
  const key = trpc.posts.get.queryKey({ postId: POST_ID });
  queryClient.setQueryData(key, bunPost);

  function answer(path: string, input: unknown) {
    const post = queryClient.getQueryData(key)!;
    if (path === "posts.get") return post;
    if (path === "posts.updateCopy") {
      const { copyId, copy } = input as Input["updateCopy"];
      queryClient.setQueryData(key, {
        ...post,
        copies: post.copies.map((row) =>
          row.id === copyId
            ? { ...row, ...copy, kicker: copy.kicker ?? "", points: [] }
            : row,
        ),
      });
    }
    if (path === "posts.deleteCopy") {
      const { copyId } = input as Input["deleteCopy"];
      queryClient.setQueryData(key, {
        ...post,
        copies: post.copies.filter((row) => row.id !== copyId),
      });
    }
    return null;
  }

  return { queryClient, trpcClient };
}
