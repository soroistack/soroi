import { useSuspenseQuery } from "@tanstack/react-query";
import { useSpace } from "~/features/personal/components/space-context";
import { useSpaceApi } from "~/features/personal/components/use-space-api";

export function useMembers() {
  const trpc = useSpaceApi();
  const space = useSpace();
  const { data } = useSuspenseQuery(trpc.members.list.queryOptions());
  const byId = new Map(data.map((member) => [member.userId, member]));
  return {
    members: data,
    memberOf: (userId: string) => byId.get(userId) ?? null,
    nameOf: (userId: string | null | undefined) => {
      const member = userId ? byId.get(userId) : undefined;
      if (member) return member.name.trim() || member.email;
      return space === "personal" ? "Someone who left" : "Former member";
    },
  };
}
