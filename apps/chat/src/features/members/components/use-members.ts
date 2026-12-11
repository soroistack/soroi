import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

export function useMembers() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.members.list.queryOptions());
  const byId = new Map(data.map((member) => [member.userId, member]));
  return {
    members: data,
    memberOf: (userId: string) => byId.get(userId) ?? null,
    nameOf: (userId: string | null | undefined) => {
      const member = userId ? byId.get(userId) : undefined;
      return member ? member.name.trim() || member.email : "Former member";
    },
  };
}
