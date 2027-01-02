import type { Member } from "~/features/chat/types";
import { useMemo } from "react";
import { useChat } from "~/features/chat/store";

function peopleOf(members: Member[]) {
  const byId = new Map(members.map((member) => [member.userId, member]));
  return {
    members,
    memberOf: (userId: string) => byId.get(userId) ?? null,
    nameOf: (userId: string) => {
      const member = byId.get(userId);
      return member ? member.name.trim() || member.email : "Former member";
    },
  };
}

export function usePeople() {
  const members = useChat((state) => state.members);
  return useMemo(() => peopleOf(members), [members]);
}
