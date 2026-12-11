import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

export function useMembers() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.members.list.queryOptions());
  const names = new Map(
    data.map((member) => [member.userId, member.name.trim() || member.email]),
  );
  return {
    members: data,
    nameOf: (userId: string | null | undefined) =>
      (userId && names.get(userId)) || "Former member",
  };
}
