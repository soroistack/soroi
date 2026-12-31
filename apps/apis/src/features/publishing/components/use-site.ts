import { useSuspenseQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { useTRPC } from "~/platform/trpc-client";

export function useSite() {
  const { slug } = useParams({ from: "/$slug" });
  const trpc = useTRPC();
  return useSuspenseQuery(trpc.public.site.queryOptions({ slug })).data;
}
