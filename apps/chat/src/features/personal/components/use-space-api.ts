import type { TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { AppRouter } from "~/platform/root-router";
import { useSpace } from "~/features/personal/components/space-context";
import { useTRPC } from "~/platform/trpc-client";

type Api = TRPCOptionsProxy<AppRouter>;

/** What both spaces answer. The queries of each have their own keys, so their data never mixes in the browser. */
export type SpaceApi = Pick<
  Api["personal"],
  "channels" | "members" | "messages" | "emojis" | "calls" | "gifs"
>;

export function useSpaceApi(): SpaceApi {
  const trpc = useTRPC();
  return useSpace() === "personal" ? trpc.personal : trpc;
}
