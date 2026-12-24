import type { HeaderWorkspaces } from "@soroi/ui";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useSpace } from "~/features/personal/components/space-context";
import { rememberSpace } from "~/features/personal/last-space";
import { useSession } from "~/features/session/components/use-session";
import { openWorkspace } from "~/features/session/functions";
import { useTRPC } from "~/platform/trpc-client";

/** The header's switcher: the person's own chats first, then their workspaces. */
export function useHeaderWorkspaces(): HeaderWorkspaces {
  const trpc = useTRPC();
  const space = useSpace();
  const session = useSession();
  const { data: unread } = useSuspenseQuery(
    trpc.channels.unreadByWorkspace.queryOptions(),
  );
  const { data: waiting } = useSuspenseQuery(
    trpc.personal.waiting.queryOptions(),
  );
  return {
    workspaces: [
      { id: PERSONAL_SPACE, name: "Personal", itemCount: waiting.total },
      ...session.workspaces.map((workspace) => ({
        ...workspace,
        itemCount: unread[workspace.id] ?? 0,
      })),
    ],
    currentId:
      space === "personal" ? PERSONAL_SPACE : (session.workspace?.id ?? null),
    onSwitch: async (id) => {
      rememberSpace(id === PERSONAL_SPACE ? "personal" : "workspace");
      // The session still has the workspace the person left for their own chats.
      const open = id === PERSONAL_SPACE || id === session.workspace?.id;
      return open ? null : openWorkspace(id);
    },
    reloadTo: (id) => (id === PERSONAL_SPACE ? "/personal" : "/"),
    itemNoun: { one: "unread chat", other: "unread chats" },
    alertElsewhere: true,
  };
}
